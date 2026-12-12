import { describe, expect, it } from 'vitest';
import { computeSessionResults, formatDuration, projectorName, toCsv } from './index';

const q = ['q1', 'q2', 'q3', 'q4'];
const a = (userId: string, questionId: string, isCorrect: boolean, answeredMs = 5000) => ({
  userId,
  questionId,
  isCorrect,
  answeredMs,
});

describe('computeSessionResults', () => {
  const res = computeSessionResults({
    questionIds: q,
    secondsPerQuestion: 30,
    passThreshold: 0.3,
    participants: ['ana', 'ben', 'cyr', 'dan'],
    members: ['ana', 'ben', 'cyr', 'dan', 'eva'],
    answers: [
      ...q.map((id) => a('ana', id, true, 3000)),
      a('ben', 'q1', true, 2000),
      a('ben', 'q2', true, 2000),
      a('ben', 'q3', false),
      a('cyr', 'q1', true, 20000), // late joiner: only one answer, 1/4 = 25 % < 30 %
      a('dan', 'q1', true, 2000),
      a('dan', 'q2', true, 2000),
      a('dan', 'q2', false, 1), // duplicate ignored
      a('dan', 'qX', true), // unknown question ignored
    ],
  });
  const by = (u: string) => res.results.find((r) => r.userId === u)!;

  it('counts unanswered questions as wrong', () => {
    expect(by('cyr')).toMatchObject({ correct: 1, total: 4, scorePct: 25, passed: false });
  });

  it('applies the threshold independent of speed', () => {
    expect(by('ben')).toMatchObject({ correct: 2, scorePct: 50, passed: true });
    expect(by('ana').passed).toBe(true);
  });

  it('ranks by points with ties sharing a rank', () => {
    expect(by('ana').rank).toBe(1);
    expect(by('ben').rank).toBe(2);
    expect(by('dan').rank).toBe(2);
    expect(by('cyr').rank).toBe(4);
  });

  it('ignores duplicate and foreign answers', () => {
    expect(by('dan').correct).toBe(2);
  });

  it('marks non-participants absent without score', () => {
    expect(res.attendance.find((x) => x.userId === 'eva')).toEqual({
      userId: 'eva',
      status: 'absent',
      scorePct: null,
      rank: null,
    });
    expect(res.attendance.find((x) => x.userId === 'cyr')!.status).toBe('absent');
  });

  it('computes stats', () => {
    expect(res.stats).toMatchObject({ present: 3, groupSize: 5, averagePct: 56 });
    expect(res.stats.hardest).toEqual({ questionId: 'q3', correctPct: 25 });
  });

  it('handles an empty session', () => {
    const empty = computeSessionResults({
      questionIds: q,
      secondsPerQuestion: 30,
      passThreshold: 0.3,
      participants: [],
      members: ['x'],
      answers: [],
    });
    expect(empty.stats).toEqual({ present: 0, groupSize: 1, averagePct: null, hardest: null });
  });
});

describe('projectorName', () => {
  const p = { full_name: 'Lucia Horváthová', nickname: 'Lucka', show_real_name: true };
  it('uses the nickname by default', () => {
    expect(projectorName(p, false)).toBe('Lucka');
  });
  it('needs both teacher and student consent for real names', () => {
    expect(projectorName(p, true)).toBe('Lucia H.');
    expect(projectorName({ ...p, show_real_name: false }, true)).toBe('Lucka');
  });
  it('falls back to an initial without a nickname', () => {
    expect(projectorName({ ...p, nickname: null, show_real_name: false }, true)).toBe('L.');
  });
});

describe('formatting', () => {
  it('formats durations', () => {
    expect(formatDuration(161_000)).toBe('2:41');
    expect(formatDuration(0)).toBe('0:00');
  });
  it('writes Excel-friendly, injection-safe CSV', () => {
    expect(
      toCsv([
        ['Meno', 'Skóre'],
        ['Ján; "Kubo"', 75],
        ['=HYPERLINK()', null],
      ]),
    ).toBe('﻿Meno;Skóre\r\n"Ján; ""Kubo""";75\r\n\'=HYPERLINK();\r\n');
  });
});

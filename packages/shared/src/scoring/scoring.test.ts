import { describe, expect, it } from 'vitest';
import {
  applyStreak,
  attendanceFromQuiz,
  attendancePercent,
  minimumCorrect,
  passesThreshold,
  pointsForAnswer,
  rankParticipants,
  scorePercent,
  summarize,
  topThree,
} from './index';

describe('attendance threshold', () => {
  it('needs 3 of 8 at 30 %', () => {
    expect(minimumCorrect(8, 0.3)).toBe(3);
    expect(passesThreshold(2, 8, 0.3)).toBe(false);
    expect(passesThreshold(3, 8, 0.3)).toBe(true);
  });

  it('is exact on float edges (3/10 = 0.3)', () => {
    expect(passesThreshold(3, 10, 0.3)).toBe(true);
    expect(passesThreshold(2, 10, 0.3)).toBe(false);
  });

  it('handles 0 % threshold and empty quiz', () => {
    expect(passesThreshold(0, 8, 0)).toBe(true);
    expect(passesThreshold(0, 0, 0.3)).toBe(false);
  });

  it('maps to present/absent', () => {
    expect(attendanceFromQuiz(6, 8, 0.3)).toBe('present');
    expect(attendanceFromQuiz(1, 8, 0.3)).toBe('absent');
  });

  it('formats percent', () => {
    expect(scorePercent(6, 8)).toBe(75);
    expect(scorePercent(9, 8)).toBe(100);
  });
});

describe('points', () => {
  it('wrong answers score 0', () => {
    expect(pointsForAnswer({ isCorrect: false, answeredMs: 100 }, 30)).toBe(0);
  });

  it('correct answers score 500..1000 by speed', () => {
    expect(pointsForAnswer({ isCorrect: true, answeredMs: 0 }, 30)).toBe(1000);
    expect(pointsForAnswer({ isCorrect: true, answeredMs: 15_000 }, 30)).toBe(750);
    expect(pointsForAnswer({ isCorrect: true, answeredMs: 30_000 }, 30)).toBe(500);
    expect(pointsForAnswer({ isCorrect: true, answeredMs: 99_000 }, 30)).toBe(500);
  });

  it('speed never changes attendance', () => {
    const slow = summarize('s', [{ isCorrect: true, answeredMs: 29_000 }], 30);
    const fast = summarize('f', [{ isCorrect: true, answeredMs: 1_000 }], 30);
    expect(slow.points).toBeLessThan(fast.points);
    expect(passesThreshold(slow.correct, 1, 0.3)).toBe(passesThreshold(fast.correct, 1, 0.3));
  });
});

describe('ranking', () => {
  const scores = [
    { userId: 'a', correct: 6, points: 4000, totalMs: 60_000 },
    { userId: 'b', correct: 7, points: 4500, totalMs: 80_000 },
    { userId: 'c', correct: 6, points: 4000, totalMs: 60_000 },
    { userId: 'd', correct: 2, points: 1500, totalMs: 10_000 },
  ];

  it('orders by points and shares ranks on full ties', () => {
    const r = rankParticipants(scores);
    expect(r.map((p) => [p.userId, p.rank])).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 2],
      ['d', 4],
    ]);
  });

  it('breaks ties by correct count, then time', () => {
    const r = rankParticipants([
      { userId: 'x', correct: 5, points: 3000, totalMs: 50_000 },
      { userId: 'y', correct: 5, points: 3000, totalMs: 40_000 },
      { userId: 'z', correct: 6, points: 3000, totalMs: 90_000 },
    ]);
    expect(r.map((p) => p.userId)).toEqual(['z', 'y', 'x']);
    expect(r.map((p) => p.rank)).toEqual([1, 2, 3]);
  });

  it('top three returns at most 3 entries', () => {
    expect(topThree(scores).map((p) => p.userId)).toEqual(['b', 'a', 'c']);
    expect(topThree([])).toEqual([]);
  });
});

describe('streaks', () => {
  it('present increments, absent resets, excused keeps', () => {
    let s = { current: 0, best: 0 };
    s = applyStreak(s, 'present');
    s = applyStreak(s, 'present');
    expect(s).toEqual({ current: 2, best: 2 });
    s = applyStreak(s, 'excused');
    expect(s).toEqual({ current: 2, best: 2 });
    s = applyStreak(s, 'absent');
    expect(s).toEqual({ current: 0, best: 2 });
  });
});

describe('attendance percent', () => {
  it('ignores excused lessons', () => {
    expect(attendancePercent(['present', 'present', 'absent', 'excused'])).toBe(67);
    expect(attendancePercent([])).toBe(100);
  });
});

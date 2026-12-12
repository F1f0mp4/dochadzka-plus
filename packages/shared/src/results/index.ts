import type { AttendanceStatus } from '../domain';
import { passesThreshold, rankParticipants, scorePercent, summarize } from '../scoring';

export interface SessionAnswer {
  userId: string;
  questionId: string;
  isCorrect: boolean;
  answeredMs: number;
}

export interface SessionResultsInput {
  questionIds: string[];
  secondsPerQuestion: number;
  passThreshold: number;
  /** Students who joined the quiz. */
  participants: string[];
  /** Every student of the lesson's group (non-participants are marked absent). */
  members: string[];
  answers: SessionAnswer[];
}

export interface StudentResult {
  userId: string;
  correct: number;
  total: number;
  scorePct: number;
  points: number;
  /** Sum of answer times of all answered questions (shown as "Čas"). */
  totalMs: number;
  rank: number;
  passed: boolean;
}

export interface AttendanceOutcome {
  userId: string;
  status: AttendanceStatus;
  scorePct: number | null;
  rank: number | null;
}

export interface SessionResults {
  results: StudentResult[];
  attendance: AttendanceOutcome[];
  stats: {
    present: number;
    groupSize: number;
    averagePct: number | null;
    /** Question with the lowest share of correct answers among participants. */
    hardest: { questionId: string; correctPct: number } | null;
  };
}

/**
 * Turns the raw answers of one finished session into ranked results and attendance.
 * Every question counts: unanswered (also after a late join) = wrong. Speed only affects points/rank.
 */
export function computeSessionResults(input: SessionResultsInput): SessionResults {
  const total = input.questionIds.length;
  const questionSet = new Set(input.questionIds);
  const participants = [...new Set(input.participants)];
  const byUser = new Map<string, SessionAnswer[]>();
  for (const a of input.answers) {
    if (!questionSet.has(a.questionId) || !participants.includes(a.userId)) continue;
    const list = byUser.get(a.userId) ?? [];
    if (!list.some((x) => x.questionId === a.questionId)) list.push(a);
    byUser.set(a.userId, list);
  }

  const scores = participants.map((userId) =>
    summarize(userId, byUser.get(userId) ?? [], input.secondsPerQuestion),
  );
  const ranked = rankParticipants(scores);
  const results: StudentResult[] = ranked.map((r) => ({
    userId: r.userId,
    correct: r.correct,
    total,
    scorePct: scorePercent(r.correct, total),
    points: r.points,
    totalMs: (byUser.get(r.userId) ?? []).reduce((n, a) => n + a.answeredMs, 0),
    rank: r.rank,
    passed: passesThreshold(r.correct, total, input.passThreshold),
  }));

  const resultByUser = new Map(results.map((r) => [r.userId, r]));
  const everyone = [...new Set([...input.members, ...participants])];
  const attendance: AttendanceOutcome[] = everyone.map((userId) => {
    const r = resultByUser.get(userId);
    return r
      ? { userId, status: r.passed ? 'present' : 'absent', scorePct: r.scorePct, rank: r.rank }
      : { userId, status: 'absent', scorePct: null, rank: null };
  });

  let hardest: SessionResults['stats']['hardest'] = null;
  if (participants.length > 0) {
    for (const questionId of input.questionIds) {
      const correct = participants.filter((u) =>
        (byUser.get(u) ?? []).some((a) => a.questionId === questionId && a.isCorrect),
      ).length;
      const correctPct = Math.round((correct / participants.length) * 100);
      if (!hardest || correctPct < hardest.correctPct) hardest = { questionId, correctPct };
    }
  }

  return {
    results,
    attendance,
    stats: {
      present: attendance.filter((a) => a.status === 'present').length,
      groupSize: everyone.length,
      averagePct:
        results.length > 0
          ? Math.round(results.reduce((n, r) => n + r.scorePct, 0) / results.length)
          : null,
      hardest,
    },
  };
}

/**
 * Name shown on the projector: the nickname by default; "Lucia H." only when the teacher enabled
 * real names AND the student allowed it in their profile.
 */
export function projectorName(
  p: { full_name: string; nickname: string | null; show_real_name: boolean },
  teacherShowsRealNames: boolean,
): string {
  const short = () => {
    const parts = p.full_name.trim().split(/\s+/);
    const first = parts[0] ?? '';
    const last = parts.length > 1 ? parts[parts.length - 1] : '';
    return last ? `${first} ${last[0]}.` : first;
  };
  if (teacherShowsRealNames && p.show_real_name) return short();
  return p.nickname?.trim() || short().split(' ')[0]!.slice(0, 1) + '.';
}

/** "2:41" from milliseconds. */
export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** CSV for Excel in Slovak locale: semicolon separator, CRLF, UTF-8 BOM, formula-injection safe. */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    let s = v === null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

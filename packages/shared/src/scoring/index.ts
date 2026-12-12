/**
 * Scoring, attendance threshold, ranking and streak rules (CLAUDE.md §5).
 * Pure functions only — no I/O. Speed affects ranking points, never attendance.
 */
import type { AttendanceStatus } from '../domain';

export interface AnswerResult {
  isCorrect: boolean;
  /** Time from question shown to answer, in ms. */
  answeredMs: number;
}

/** Max ranking points for one correct answer; the slowest correct answer gets half. */
export const MAX_POINTS_PER_QUESTION = 1000;
export const MIN_POINTS_PER_CORRECT = 500;

/** Fraction of correct answers, 0..1. `total` is the session's question count (unanswered = wrong). */
export function scoreFraction(correct: number, total: number): number {
  if (total <= 0) return 0;
  return clamp(correct, 0, total) / total;
}

/** Score as an integer percentage, 0..100. */
export function scorePercent(correct: number, total: number): number {
  return Math.round(scoreFraction(correct, total) * 100);
}

/**
 * Attendance rule: correct / total ≥ threshold → present.
 * Uses integer comparison to avoid float edge cases (e.g. 3/10 vs 0.3).
 */
export function passesThreshold(correct: number, total: number, threshold: number): boolean {
  if (total <= 0) return false;
  return correct >= minimumCorrect(total, threshold);
}

/** Minimum number of correct answers needed to pass. */
export function minimumCorrect(total: number, threshold: number): number {
  return Math.ceil(total * threshold - 1e-9);
}

export function attendanceFromQuiz(
  correct: number,
  total: number,
  threshold: number,
): Extract<AttendanceStatus, 'present' | 'absent'> {
  return passesThreshold(correct, total, threshold) ? 'present' : 'absent';
}

/** Points for one answer: wrong → 0; correct → 500..1000, linearly faster = more. */
export function pointsForAnswer(answer: AnswerResult, secondsPerQuestion: number): number {
  if (!answer.isCorrect) return 0;
  const limitMs = secondsPerQuestion * 1000;
  const speed = 1 - clamp(answer.answeredMs, 0, limitMs) / limitMs;
  return Math.round(
    MIN_POINTS_PER_CORRECT + (MAX_POINTS_PER_QUESTION - MIN_POINTS_PER_CORRECT) * speed,
  );
}

export interface ParticipantScore {
  userId: string;
  correct: number;
  points: number;
  /** Sum of answer times for correct answers — tie-breaker. */
  totalMs: number;
}

export function summarize(
  userId: string,
  answers: AnswerResult[],
  secondsPerQuestion: number,
): ParticipantScore {
  let correct = 0;
  let points = 0;
  let totalMs = 0;
  for (const a of answers) {
    points += pointsForAnswer(a, secondsPerQuestion);
    if (a.isCorrect) {
      correct += 1;
      totalMs += a.answeredMs;
    }
  }
  return { userId, correct, points, totalMs };
}

export interface RankedParticipant extends ParticipantScore {
  /** 1-based competition rank ("1, 2, 2, 4"). */
  rank: number;
}

/** Order by points desc, then correct desc, then total time asc. Equal on all three → same rank. */
export function rankParticipants(scores: ParticipantScore[]): RankedParticipant[] {
  const sorted = [...scores].sort(
    (a, b) => b.points - a.points || b.correct - a.correct || a.totalMs - b.totalMs,
  );
  const ranked: RankedParticipant[] = [];
  sorted.forEach((s, i) => {
    const prev = ranked[i - 1];
    const tied =
      prev !== undefined &&
      prev.points === s.points &&
      prev.correct === s.correct &&
      prev.totalMs === s.totalMs;
    ranked.push({ ...s, rank: tied ? prev.rank : i + 1 });
  });
  return ranked;
}

export function topThree(scores: ParticipantScore[]): RankedParticipant[] {
  return rankParticipants(scores)
    .filter((p) => p.rank <= 3)
    .slice(0, 3);
}

export interface StreakState {
  current: number;
  best: number;
}

/** Present → +1; absent → reset to 0; excused → unchanged. */
export function applyStreak(state: StreakState, status: AttendanceStatus): StreakState {
  switch (status) {
    case 'present': {
      const current = state.current + 1;
      return { current, best: Math.max(state.best, current) };
    }
    case 'absent':
      return { current: 0, best: state.best };
    case 'excused':
      return state;
  }
}

/** Attendance % for a subject; excused lessons are left out of the denominator. */
export function attendancePercent(statuses: AttendanceStatus[]): number {
  const counted = statuses.filter((s) => s !== 'excused');
  if (counted.length === 0) return 100;
  const present = counted.filter((s) => s === 'present').length;
  return Math.round((present / counted.length) * 100);
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

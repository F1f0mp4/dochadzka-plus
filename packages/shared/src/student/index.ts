import type { AttendanceStatus } from '../domain';
import { attendancePercent } from '../scoring';

/**
 * How many more lessons in a row the student has to attend to reach `minPct`.
 * 0 when already at or above it; null when it can never be reached (minimum 100 % after an absence).
 */
export function lessonsNeeded(present: number, counted: number, minPct: number): number | null {
  const min = minPct / 100;
  if (counted === 0 || present / counted >= min) return 0;
  if (min >= 1) return null;
  // (present + n) / (counted + n) >= min  ⇔  n >= (min·counted − present) / (1 − min)
  return Math.ceil((min * counted - present) / (1 - min) - 1e-9);
}

export interface SubjectRecord {
  subjectId: string;
  status: AttendanceStatus;
}

export interface SubjectInfo {
  id: string;
  name: string;
  code: string;
  minAttendancePct: number;
}

export interface SubjectStats extends SubjectInfo {
  present: number;
  /** Lessons that count (excused are left out). */
  counted: number;
  percent: number;
  below: boolean;
  needed: number | null;
}

/** Per-subject attendance for S2/S6. Subjects without any record yet show 100 % (nothing missed). */
export function subjectStats(records: SubjectRecord[], subjects: SubjectInfo[]): SubjectStats[] {
  return subjects.map((s) => {
    const statuses = records.filter((r) => r.subjectId === s.id).map((r) => r.status);
    const counted = statuses.filter((x) => x !== 'excused').length;
    const present = statuses.filter((x) => x === 'present').length;
    const percent = attendancePercent(statuses);
    return {
      ...s,
      present,
      counted,
      percent,
      below: counted > 0 && percent < s.minAttendancePct,
      needed: lessonsNeeded(present, counted, s.minAttendancePct),
    };
  });
}

/** Whole-semester figure for the ring on S2: "41 zo 47 hodín". */
export function semesterStats(records: { status: AttendanceStatus }[]) {
  const statuses = records.map((r) => r.status);
  return {
    present: statuses.filter((s) => s === 'present').length,
    counted: statuses.filter((s) => s !== 'excused').length,
    percent: attendancePercent(statuses),
  };
}

/** Whole minutes until `start` (rounded up), 0 when it has started. */
export function minutesUntil(start: Date | string, now: Date | number): number {
  const ms = new Date(start).getTime() - new Date(now).getTime();
  return ms <= 0 ? 0 : Math.ceil(ms / 60_000);
}

/** Monday 00:00 (local time) of the week containing `date`. */
export function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Local "YYYY-MM-DD" key, for grouping lessons by day. */
export function dayKey(date: Date | string): string {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Monday-first month grid for the calendar view: rows of 7, days outside the month are null. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const cells: (Date | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

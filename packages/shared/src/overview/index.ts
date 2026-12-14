import type { AttendanceStatus } from '../domain';
import { attendancePercent } from '../scoring';
import { lessonsNeeded } from '../student';

/** T7 — students × lessons attendance matrix for one subject. Pure, so it is unit-tested. */

export interface OverviewLessonInput {
  id: string;
  startsAt: string;
  groupId: string;
}

export interface OverviewStudentInput {
  id: string;
  name: string;
  groupId: string;
}

export interface OverviewRecordInput {
  lessonId: string;
  userId: string;
  status: AttendanceStatus;
}

export interface OverviewFilter {
  /** Only this group; null = all groups of the subject. */
  groupId: string | null;
  /** Inclusive "YYYY-MM-DD" bounds in `timeZone`. */
  from: string | null;
  to: string | null;
  /** Only students under the minimum. */
  belowOnly: boolean;
}

/** null = no record for that lesson (the student is in another group or joined later). */
export type OverviewCell = AttendanceStatus | null;

export interface OverviewRow {
  studentId: string;
  name: string;
  groupId: string;
  cells: OverviewCell[];
  present: number;
  excused: number;
  /** Lessons that count: present + absent (excused are left out). */
  counted: number;
  percent: number;
  below: boolean;
  /** Lessons in a row still needed to reach the minimum; null when it cannot be reached. */
  needed: number | null;
}

export interface Overview<L extends OverviewLessonInput> {
  /** Lessons with at least one attendance record, oldest first. */
  lessons: L[];
  rows: OverviewRow[];
  summary: {
    students: number;
    below: number;
    /** Mean of the students' percentages that have a counted lesson; null when none has. */
    averagePercent: number | null;
  };
}

/** "YYYY-MM-DD" of `date` as seen in `timeZone` (the faculty's local calendar day). */
export function localDay(date: Date | string, timeZone: string): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(date));
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Accepts only a well-formed "YYYY-MM-DD" from a query string. */
export function parseDay(value: unknown): string | null {
  return typeof value === 'string' && DAY.test(value) && !Number.isNaN(Date.parse(value))
    ? value
    : null;
}

export function buildOverview<L extends OverviewLessonInput>(input: {
  lessons: L[];
  students: OverviewStudentInput[];
  records: OverviewRecordInput[];
  minAttendancePct: number;
  filter: OverviewFilter;
  timeZone: string;
  locale?: string;
}): Overview<L> {
  const { filter, timeZone } = input;

  const recorded = new Set(input.records.map((r) => r.lessonId));
  const lessons = input.lessons
    .filter((l) => recorded.has(l.id))
    .filter((l) => filter.groupId === null || l.groupId === filter.groupId)
    .filter((l) => {
      const day = localDay(l.startsAt, timeZone);
      return (!filter.from || day >= filter.from) && (!filter.to || day <= filter.to);
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const byKey = new Map(input.records.map((r) => [`${r.lessonId}:${r.userId}`, r.status]));

  const collator = new Intl.Collator(input.locale ?? 'sk');
  const allRows = input.students
    .filter((s) => filter.groupId === null || s.groupId === filter.groupId)
    .map((s): OverviewRow => {
      const cells = lessons.map((l) => byKey.get(`${l.id}:${s.id}`) ?? null);
      const statuses = cells.filter((c): c is AttendanceStatus => c !== null);
      const present = statuses.filter((c) => c === 'present').length;
      const excused = statuses.filter((c) => c === 'excused').length;
      const counted = statuses.length - excused;
      const percent = attendancePercent(statuses);
      return {
        studentId: s.id,
        name: s.name,
        groupId: s.groupId,
        cells,
        present,
        excused,
        counted,
        percent,
        below: counted > 0 && percent < input.minAttendancePct,
        needed: lessonsNeeded(present, counted, input.minAttendancePct),
      };
    })
    .sort((a, b) => collator.compare(a.name, b.name));

  const withData = allRows.filter((r) => r.counted > 0);
  const summary = {
    students: allRows.length,
    below: allRows.filter((r) => r.below).length,
    averagePercent:
      withData.length === 0
        ? null
        : Math.round(withData.reduce((sum, r) => sum + r.percent, 0) / withData.length),
  };

  return {
    lessons,
    rows: filter.belowOnly ? allRows.filter((r) => r.below) : allRows,
    summary,
  };
}

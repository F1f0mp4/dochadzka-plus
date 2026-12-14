import { describe, expect, it } from 'vitest';
import { buildOverview, localDay, parseDay, type OverviewFilter } from './index';

const TZ = 'Europe/Bratislava';
const all: OverviewFilter = { groupId: null, from: null, to: null, belowOnly: false };

const lessons = [
  { id: 'l2', startsAt: '2026-12-08T09:00:00Z', groupId: 'g1' },
  { id: 'l1', startsAt: '2026-12-01T09:00:00Z', groupId: 'g1' },
  { id: 'l3', startsAt: '2026-12-02T09:00:00Z', groupId: 'g2' },
  { id: 'l4', startsAt: '2026-12-15T09:00:00Z', groupId: 'g1' }, // no records yet
];
const students = [
  { id: 'zuzana', name: 'Zuzana Nová', groupId: 'g1' },
  { id: 'adam', name: 'Adam Kováč', groupId: 'g1' },
  { id: 'cyril', name: 'Čyril Bača', groupId: 'g1' },
  { id: 'eva', name: 'Eva Malá', groupId: 'g2' },
];
const records = [
  { lessonId: 'l1', userId: 'zuzana', status: 'present' as const },
  { lessonId: 'l2', userId: 'zuzana', status: 'absent' as const },
  { lessonId: 'l1', userId: 'adam', status: 'present' as const },
  { lessonId: 'l2', userId: 'adam', status: 'present' as const },
  { lessonId: 'l1', userId: 'cyril', status: 'excused' as const },
  // cyril has no record for l2 (joined later)
  { lessonId: 'l3', userId: 'eva', status: 'present' as const },
];

const build = (filter: Partial<OverviewFilter> = {}) =>
  buildOverview({
    lessons,
    students,
    records,
    minAttendancePct: 80,
    filter: { ...all, ...filter },
    timeZone: TZ,
  });

describe('buildOverview', () => {
  it('keeps only lessons with records, oldest first', () => {
    expect(build().lessons.map((l) => l.id)).toEqual(['l1', 'l3', 'l2']);
  });

  it('builds cells, percent and the below-minimum flag', () => {
    const o = build({ groupId: 'g1' });
    expect(o.lessons.map((l) => l.id)).toEqual(['l1', 'l2']);
    const byId = Object.fromEntries(o.rows.map((r) => [r.studentId, r]));
    expect(byId.zuzana).toMatchObject({
      cells: ['present', 'absent'],
      present: 1,
      counted: 2,
      percent: 50,
      below: true,
      needed: 3,
    });
    expect(byId.adam).toMatchObject({ percent: 100, below: false, needed: 0 });
    // Excused does not count and a missing record is not an absence.
    expect(byId.cyril).toMatchObject({
      cells: ['excused', null],
      excused: 1,
      counted: 0,
      percent: 100,
      below: false,
    });
  });

  it('sorts by name with Slovak collation', () => {
    expect(build({ groupId: 'g1' }).rows.map((r) => r.studentId)).toEqual([
      'adam',
      'cyril',
      'zuzana',
    ]);
  });

  it('filters by date range in the faculty time zone', () => {
    // 2026-12-01T23:30Z is already 2 December in Bratislava.
    const late = buildOverview({
      lessons: [{ id: 'x', startsAt: '2026-12-01T23:30:00Z', groupId: 'g1' }],
      students: [],
      records: [{ lessonId: 'x', userId: 'adam', status: 'present' }],
      minAttendancePct: 80,
      filter: { ...all, from: '2026-12-02', to: '2026-12-02' },
      timeZone: TZ,
    });
    expect(late.lessons).toHaveLength(1);
    expect(build({ from: '2026-12-02', to: '2026-12-07' }).lessons.map((l) => l.id)).toEqual([
      'l3',
    ]);
  });

  it('summarizes and can show only students under the minimum', () => {
    const o = build({ groupId: 'g1', belowOnly: true });
    expect(o.rows.map((r) => r.studentId)).toEqual(['zuzana']);
    // Summary covers the whole group, not only the shown rows; cyril has nothing counted.
    expect(o.summary).toEqual({ students: 3, below: 1, averagePercent: 75 });
  });

  it('has no average when nothing is counted', () => {
    const o = buildOverview({
      lessons,
      students,
      records: [],
      minAttendancePct: 80,
      filter: all,
      timeZone: TZ,
    });
    expect(o.lessons).toEqual([]);
    expect(o.summary.averagePercent).toBeNull();
  });
});

describe('days', () => {
  it('localDay uses the given time zone', () => {
    expect(localDay('2026-12-01T23:30:00Z', TZ)).toBe('2026-12-02');
    expect(localDay('2026-12-01T23:30:00Z', 'UTC')).toBe('2026-12-01');
  });

  it('parseDay accepts only YYYY-MM-DD', () => {
    expect(parseDay('2026-12-01')).toBe('2026-12-01');
    expect(parseDay('2026-13-45')).toBeNull();
    expect(parseDay('1.12.2026')).toBeNull();
    expect(parseDay(['2026-12-01'])).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import {
  dayKey,
  lessonsNeeded,
  minutesUntil,
  monthGrid,
  semesterStats,
  startOfWeek,
  subjectStats,
} from './index';

describe('lessonsNeeded', () => {
  it('is 0 at or above the minimum', () => {
    expect(lessonsNeeded(8, 10, 80)).toBe(0);
    expect(lessonsNeeded(0, 0, 80)).toBe(0);
  });
  it('matches the mockup: 78 % with minimum 80 % needs 2 more', () => {
    // 14 of 18 = 78 %; 16 of 20 = 80 %
    expect(lessonsNeeded(14, 18, 80)).toBe(2);
    expect(lessonsNeeded(7, 9, 80)).toBe(1); // 8 / 10
  });
  it('lands exactly on the minimum', () => {
    expect(lessonsNeeded(3, 5, 80)).toBe(5); // 8 / 10
  });
  it('is null when 100 % is required after an absence', () => {
    expect(lessonsNeeded(4, 5, 100)).toBeNull();
  });
});

describe('subjectStats', () => {
  const subjects = [
    { id: 'db', name: 'Databázy', code: 'DBS', minAttendancePct: 80 },
    { id: 'st', name: 'Štatistika', code: 'STA', minAttendancePct: 80 },
  ];
  it('leaves excused out and flags subjects under the minimum', () => {
    const [db, st] = subjectStats(
      [
        { subjectId: 'db', status: 'present' },
        { subjectId: 'db', status: 'absent' },
        { subjectId: 'db', status: 'excused' },
      ],
      subjects,
    );
    expect(db).toMatchObject({ present: 1, counted: 2, percent: 50, below: true, needed: 3 });
    expect(st).toMatchObject({ counted: 0, percent: 100, below: false, needed: 0 });
  });
  it('sums the semester', () => {
    expect(
      semesterStats([{ status: 'present' }, { status: 'excused' }, { status: 'absent' }]),
    ).toEqual({
      present: 1,
      counted: 2,
      percent: 50,
    });
  });
});

describe('dates', () => {
  it('counts minutes until a lesson', () => {
    const now = new Date(2026, 11, 12, 10, 25, 0);
    expect(minutesUntil(new Date(2026, 11, 12, 10, 50), now)).toBe(25);
    expect(minutesUntil(new Date(2026, 11, 12, 10, 25, 30), now)).toBe(1);
    expect(minutesUntil(new Date(2026, 11, 12, 10, 0), now)).toBe(0);
  });
  it('starts weeks on Monday', () => {
    expect(dayKey(startOfWeek(new Date(2026, 11, 12)))).toBe('2026-12-07'); // Saturday → Monday
    expect(dayKey(startOfWeek(new Date(2026, 11, 13)))).toBe('2026-12-07'); // Sunday
    expect(dayKey(startOfWeek(new Date(2026, 11, 14)))).toBe('2026-12-14'); // Monday
  });
  it('builds a Monday-first month grid', () => {
    const grid = monthGrid(2026, 11); // December 2026 starts on Tuesday
    expect(grid[0]![0]).toBeNull();
    expect(grid[0]![1]!.getDate()).toBe(1);
    expect(grid.every((w) => w.length === 7)).toBe(true);
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
  });
});

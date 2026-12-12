import type { AttendanceStatus, BadgeKey, LessonType } from '@dochadzka/shared';
import type { SubjectInfo } from '@dochadzka/shared/student';
import { supabase } from './supabase';

export type TimetableLesson = {
  id: string;
  title: string;
  type: LessonType;
  startsAt: string;
  endsAt: string;
  room: string;
  subject: SubjectInfo;
  group: string;
  teacher: string | null;
};

type LessonRow = {
  id: string;
  title: string;
  type: LessonType;
  starts_at: string;
  ends_at: string;
  room: string;
  subjects: { id: string; name: string; code: string; min_attendance_pct: number } | null;
  groups: { name: string } | null;
  teacher: { full_name: string } | null;
};

const LESSON_COLUMNS =
  'id, title, type, starts_at, ends_at, room, subjects(id, name, code, min_attendance_pct), groups(name), teacher:profiles!teacher_id(full_name)';

const toLesson = (l: LessonRow): TimetableLesson => ({
  id: l.id,
  title: l.title,
  type: l.type,
  startsAt: l.starts_at,
  endsAt: l.ends_at,
  room: l.room,
  subject: {
    id: l.subjects?.id ?? '',
    name: l.subjects?.name ?? '',
    code: l.subjects?.code ?? '',
    minAttendancePct: l.subjects?.min_attendance_pct ?? 80,
  },
  group: l.groups?.name ?? '',
  teacher: l.teacher?.full_name ?? null,
});

/** Lessons of the student's groups between two instants (RLS limits rows to own groups). */
export async function loadLessons(from: Date, to: Date): Promise<TimetableLesson[]> {
  const { data, error } = await supabase
    .from('lessons')
    .select(LESSON_COLUMNS)
    .gte('starts_at', from.toISOString())
    .lt('starts_at', to.toISOString())
    .order('starts_at')
    .returns<LessonRow[]>();
  if (error) throw error;
  return (data ?? []).map(toLesson);
}

/** Every subject the student has lessons in. */
export async function loadSubjects(): Promise<SubjectInfo[]> {
  const { data, error } = await supabase
    .from('lessons')
    .select('subjects(id, name, code, min_attendance_pct)')
    .returns<{ subjects: LessonRow['subjects'] }[]>();
  if (error) throw error;
  const byId = new Map<string, SubjectInfo>();
  for (const row of data ?? []) {
    const s = row.subjects;
    if (s && !byId.has(s.id)) {
      byId.set(s.id, {
        id: s.id,
        name: s.name,
        code: s.code,
        minAttendancePct: s.min_attendance_pct,
      });
    }
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'sk'));
}

export type AttendanceEntry = {
  lessonId: string;
  status: AttendanceStatus;
  scorePct: number | null;
  startsAt: string;
  type: LessonType;
  title: string;
  subjectId: string;
};

/** Own attendance history, newest first. */
export async function loadAttendance(userId: string): Promise<AttendanceEntry[]> {
  const { data, error } = await supabase
    .from('attendance')
    .select('lesson_id, status, score_pct, lessons(starts_at, type, title, subject_id)')
    .eq('user_id', userId)
    .returns<
      {
        lesson_id: string;
        status: AttendanceStatus;
        score_pct: number | null;
        lessons: { starts_at: string; type: LessonType; title: string; subject_id: string } | null;
      }[]
    >();
  if (error) throw error;
  return (data ?? [])
    .filter((a) => a.lessons)
    .map((a) => ({
      lessonId: a.lesson_id,
      status: a.status,
      scorePct: a.score_pct,
      startsAt: a.lessons!.starts_at,
      type: a.lessons!.type,
      title: a.lessons!.title,
      subjectId: a.lessons!.subject_id,
    }))
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}

export type Gamification = {
  points: number;
  streak: number;
  bestStreak: number;
  badges: { key: BadgeKey; earnedAt: string }[];
};

export async function loadGamification(userId: string): Promise<Gamification> {
  const [g, b] = await Promise.all([
    supabase
      .from('gamification')
      .select('points_total, streak_current, streak_best')
      .eq('user_id', userId)
      .maybeSingle<{ points_total: number; streak_current: number; streak_best: number }>(),
    supabase
      .from('badges')
      .select('badge_key, earned_at')
      .eq('user_id', userId)
      .returns<{ badge_key: BadgeKey; earned_at: string }[]>(),
  ]);
  return {
    points: g.data?.points_total ?? 0,
    streak: g.data?.streak_current ?? 0,
    bestStreak: g.data?.streak_best ?? 0,
    badges: (b.data ?? []).map((x) => ({ key: x.badge_key, earnedAt: x.earned_at })),
  };
}

export async function loadGroups(userId: string): Promise<string[]> {
  const { data } = await supabase
    .from('group_members')
    .select('groups(name)')
    .eq('user_id', userId)
    .returns<{ groups: { name: string } | null }[]>();
  return [
    ...new Set((data ?? []).map((g) => g.groups?.name).filter((n): n is string => !!n)),
  ].sort();
}

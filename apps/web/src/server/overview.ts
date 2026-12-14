import 'server-only';
import type { AttendanceStatus, LessonType } from '@dochadzka/shared';
import { buildOverview, type Overview, type OverviewFilter } from '@dochadzka/shared/overview';
import { createClient } from '@/lib/supabase/server';

export const FACULTY_TIME_ZONE = 'Europe/Bratislava';

export type OverviewSubject = { id: string; name: string; code: string; minAttendancePct: number };
export type OverviewGroup = { id: string; name: string };
export type OverviewLesson = {
  id: string;
  title: string;
  type: LessonType;
  startsAt: string;
  groupId: string;
};

export type AttendanceOverview = {
  subjects: OverviewSubject[];
  subject: OverviewSubject | null;
  groups: OverviewGroup[];
  filter: OverviewFilter;
  overview: Overview<OverviewLesson> | null;
};

type LessonRow = {
  id: string;
  title: string;
  type: LessonType;
  starts_at: string;
  group_id: string;
  subjects: { id: string; name: string; code: string; min_attendance_pct: number } | null;
  groups: { id: string; name: string } | null;
  attendance: { user_id: string; status: AttendanceStatus }[];
};

type MemberRow = {
  group_id: string;
  user_id: string;
  profiles: { full_name: string; email: string } | null;
};

/**
 * T7 data: the teacher's subjects, and for the chosen one the students × lessons matrix.
 * Reads go through RLS (own lessons, their attendance, members of their groups).
 */
export async function getAttendanceOverview(
  teacherId: string,
  params: { subjectId: string | null; filter: OverviewFilter; locale: string },
): Promise<AttendanceOverview> {
  const supabase = await createClient();
  const { data: lessons, error } = await supabase
    .from('lessons')
    .select(
      'id, title, type, starts_at, group_id, subjects(id, name, code, min_attendance_pct), groups(id, name), attendance(user_id, status)',
    )
    .eq('teacher_id', teacherId)
    .order('starts_at')
    .returns<LessonRow[]>();
  if (error) throw error;

  const subjectMap = new Map<string, OverviewSubject>();
  for (const l of lessons) {
    if (l.subjects && !subjectMap.has(l.subjects.id)) {
      subjectMap.set(l.subjects.id, {
        id: l.subjects.id,
        name: l.subjects.name,
        code: l.subjects.code,
        minAttendancePct: l.subjects.min_attendance_pct,
      });
    }
  }
  const collator = new Intl.Collator(params.locale);
  const subjects = [...subjectMap.values()].sort((a, b) => collator.compare(a.name, b.name));
  const subject = (params.subjectId && subjectMap.get(params.subjectId)) || subjects[0] || null;
  if (!subject) {
    return { subjects, subject: null, groups: [], filter: params.filter, overview: null };
  }

  const subjectLessons = lessons.filter((l) => l.subjects?.id === subject.id);
  const groupMap = new Map<string, OverviewGroup>();
  for (const l of subjectLessons) if (l.groups) groupMap.set(l.groups.id, l.groups);
  const groups = [...groupMap.values()].sort((a, b) => collator.compare(a.name, b.name));

  // A group from another subject (stale link) falls back to all groups.
  const filter: OverviewFilter = {
    ...params.filter,
    groupId:
      params.filter.groupId && groupMap.has(params.filter.groupId) ? params.filter.groupId : null,
  };

  const { data: members, error: membersError } = await supabase
    .from('group_members')
    .select('group_id, user_id, profiles(full_name, email)')
    .in('group_id', [...groupMap.keys()])
    .returns<MemberRow[]>();
  if (membersError) throw membersError;

  const seen = new Set<string>();
  const students = members.flatMap((m) => {
    if (seen.has(m.user_id)) return [];
    seen.add(m.user_id);
    const name = m.profiles?.full_name.trim() || m.profiles?.email || '';
    return [{ id: m.user_id, name, groupId: m.group_id }];
  });

  const overview = buildOverview({
    lessons: subjectLessons.map((l) => ({
      id: l.id,
      title: l.title,
      type: l.type,
      startsAt: l.starts_at,
      groupId: l.group_id,
    })),
    students,
    records: subjectLessons.flatMap((l) =>
      l.attendance.map((a) => ({ lessonId: l.id, userId: a.user_id, status: a.status })),
    ),
    minAttendancePct: subject.minAttendancePct,
    filter,
    timeZone: FACULTY_TIME_ZONE,
    locale: params.locale,
  });

  return { subjects, subject, groups, filter, overview };
}

import 'server-only';
import type { AttendanceStatus } from '@dochadzka/shared';
import { computeSessionResults, projectorName } from '@dochadzka/shared/results';
import { sessionSettingsSchema, teacherSessionStateSchema } from '@dochadzka/shared/schemas';
import { createClient } from '@/lib/supabase/server';

export type SessionAction =
  | 'start'
  | 'pause'
  | 'resume'
  | 'next'
  | 'finish'
  | 'podium'
  | 'names_on'
  | 'names_off'
  | 'confirm';

/** Opens (or returns) the lesson's live session. Fails while questions are unapproved. */
export async function openSession(lessonId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('open_quiz_session', { p_lesson: lessonId });
  if (error) {
    const known = ['unapproved_questions', 'no_questions'].find((c) => error.message.includes(c));
    return {
      ok: false as const,
      error: (known ?? 'failed') as 'unapproved_questions' | 'no_questions' | 'failed',
    };
  }
  return { ok: true as const, sessionId: data as string };
}

export async function getTeacherState(sessionId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('teacher_session_state', { p_session: sessionId });
  if (error) return null;
  return teacherSessionStateSchema.parse(data);
}

/** Latest session of a lesson (live first, then the most recent finished one). */
export async function latestSession(lessonId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('quiz_sessions')
    .select('id, status, created_at')
    .eq('lesson_id', lessonId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<{
      id: string;
      status: 'lobby' | 'running' | 'finished' | 'confirmed';
      created_at: string;
    }>();
  return data;
}

type SessionRow = {
  id: string;
  lesson_id: string;
  status: string;
  settings: unknown;
  question_ids: string[];
  results_ready: boolean;
  lessons: { group_id: string } | null;
};

/**
 * Scores a finished session with packages/shared and writes quiz_results + attendance.
 * Idempotent. Teacher overrides already in attendance are kept.
 */
export async function finalizeResults(sessionId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: s } = await supabase
    .from('quiz_sessions')
    .select('id, lesson_id, status, settings, question_ids, results_ready, lessons(group_id)')
    .eq('id', sessionId)
    .maybeSingle<SessionRow>();
  if (!s || s.status !== 'finished' || !s.lessons) return false;
  if (s.results_ready) return true;
  const settings = sessionSettingsSchema.parse(s.settings);

  const [participants, answers, members, overrides] = await Promise.all([
    supabase
      .from('quiz_participants')
      .select('user_id')
      .eq('session_id', sessionId)
      .returns<{ user_id: string }[]>(),
    supabase
      .from('answers')
      .select('user_id, question_id, is_correct, answered_ms')
      .eq('session_id', sessionId)
      .returns<
        { user_id: string; question_id: string; is_correct: boolean; answered_ms: number }[]
      >(),
    supabase
      .from('group_members')
      .select('user_id')
      .eq('group_id', s.lessons.group_id)
      .returns<{ user_id: string }[]>(),
    supabase
      .from('attendance')
      .select('user_id')
      .eq('lesson_id', s.lesson_id)
      .eq('source', 'override')
      .returns<{ user_id: string }[]>(),
  ]);
  for (const r of [participants, answers, members, overrides]) if (r.error) throw r.error;

  const computed = computeSessionResults({
    questionIds: s.question_ids,
    secondsPerQuestion: settings.seconds_per_question,
    passThreshold: settings.pass_threshold,
    participants: participants.data!.map((p) => p.user_id),
    // Teachers see group membership only through their lessons; members of the group are the students.
    members: members.data!.map((m) => m.user_id),
    answers: answers.data!.map((a) => ({
      userId: a.user_id,
      questionId: a.question_id,
      isCorrect: a.is_correct,
      answeredMs: a.answered_ms,
    })),
  });

  if (computed.results.length > 0) {
    const { error } = await supabase.from('quiz_results').upsert(
      computed.results.map((r) => ({
        session_id: sessionId,
        user_id: r.userId,
        correct: r.correct,
        total: r.total,
        score_pct: r.scorePct,
        points: r.points,
        total_ms: r.totalMs,
        rank: r.rank,
        passed: r.passed,
      })),
    );
    if (error) throw error;
  }

  const overridden = new Set(overrides.data!.map((o) => o.user_id));
  const rows = computed.attendance
    .filter((a) => !overridden.has(a.userId))
    .map((a) => ({
      lesson_id: s.lesson_id,
      user_id: a.userId,
      status: a.status,
      score_pct: a.scorePct,
      rank: a.rank,
      source: 'quiz' as const,
    }));
  if (rows.length > 0) {
    const { error } = await supabase.from('attendance').upsert(rows);
    if (error) throw error;
  }

  const { error } = await supabase
    .from('quiz_sessions')
    .update({ results_ready: true })
    .eq('id', sessionId);
  if (error) throw error;
  return true;
}

export type PodiumEntry = {
  rank: number;
  name: string;
  initials: string;
  scorePct: number;
  points: number;
};

/** Top 3 for the projector (P3): nicknames unless real names are enabled and allowed. */
export async function getPodium(sessionId: string) {
  const supabase = await createClient();
  const [{ data: s }, { data: rows }] = await Promise.all([
    supabase
      .from('quiz_sessions')
      .select('settings, lesson_id')
      .eq('id', sessionId)
      .maybeSingle<{ settings: unknown; lesson_id: string }>(),
    supabase
      .from('quiz_results')
      .select('rank, score_pct, points, passed, profiles(full_name, nickname, show_real_name)')
      .eq('session_id', sessionId)
      .order('rank')
      .returns<
        {
          rank: number;
          score_pct: number;
          points: number;
          passed: boolean;
          profiles: { full_name: string; nickname: string | null; show_real_name: boolean } | null;
        }[]
      >(),
  ]);
  if (!s || !rows) return null;
  const real = sessionSettingsSchema.parse(s.settings).show_real_names;
  const podium: PodiumEntry[] = rows
    .filter((r) => r.rank <= 3 && r.profiles)
    .slice(0, 3)
    .map((r) => {
      const name = projectorName(r.profiles!, real);
      return {
        rank: r.rank,
        name,
        initials: name
          .replace(/[^\p{L}]/gu, '')
          .slice(0, 2)
          .toUpperCase(),
        scorePct: r.score_pct,
        points: r.points,
      };
    });
  const { count } = await supabase
    .from('attendance')
    .select('user_id', { count: 'exact', head: true })
    .eq('lesson_id', s.lesson_id)
    .eq('status', 'present');
  return { podium, present: count ?? 0 };
}

export type ResultRow = {
  userId: string;
  fullName: string;
  email: string;
  rank: number | null;
  scorePct: number | null;
  correct: number | null;
  total: number | null;
  points: number | null;
  totalMs: number | null;
  joined: boolean;
  status: AttendanceStatus | null;
  source: 'quiz' | 'override' | null;
};

/** Everything T6 shows for the lesson's latest finished session. */
export async function getLessonResults(lessonId: string) {
  const supabase = await createClient();
  const { data: s } = await supabase
    .from('quiz_sessions')
    .select('id, status, ended_at, results_ready, question_ids, lessons(group_id)')
    .eq('lesson_id', lessonId)
    .in('status', ['finished', 'confirmed'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<{
      id: string;
      status: 'finished' | 'confirmed';
      ended_at: string | null;
      results_ready: boolean;
      question_ids: string[];
      lessons: { group_id: string } | null;
    }>();
  if (!s || !s.lessons) return null;

  const [members, results, attendance, questions, answers] = await Promise.all([
    supabase
      .from('group_members')
      .select('user_id, profiles(full_name, email)')
      .eq('group_id', s.lessons.group_id)
      .returns<{ user_id: string; profiles: { full_name: string; email: string } | null }[]>(),
    supabase
      .from('quiz_results')
      .select('user_id, rank, score_pct, correct, total, points, total_ms')
      .eq('session_id', s.id)
      .returns<
        {
          user_id: string;
          rank: number;
          score_pct: number;
          correct: number;
          total: number;
          points: number;
          total_ms: number;
        }[]
      >(),
    supabase
      .from('attendance')
      .select('user_id, status, source')
      .eq('lesson_id', lessonId)
      .returns<{ user_id: string; status: AttendanceStatus; source: 'quiz' | 'override' }[]>(),
    supabase
      .from('questions')
      .select('id, text')
      .in('id', s.question_ids)
      .returns<{ id: string; text: string }[]>(),
    supabase
      .from('answers')
      .select('question_id, is_correct')
      .eq('session_id', s.id)
      .returns<{ question_id: string; is_correct: boolean }[]>(),
  ]);

  const resultBy = new Map((results.data ?? []).map((r) => [r.user_id, r]));
  const attendanceBy = new Map((attendance.data ?? []).map((a) => [a.user_id, a]));
  const rows: ResultRow[] = (members.data ?? []).map((m) => {
    const r = resultBy.get(m.user_id);
    const a = attendanceBy.get(m.user_id);
    return {
      userId: m.user_id,
      fullName: m.profiles?.full_name ?? '',
      email: m.profiles?.email ?? '',
      rank: r?.rank ?? null,
      scorePct: r?.score_pct ?? null,
      correct: r?.correct ?? null,
      total: r?.total ?? null,
      points: r?.points ?? null,
      totalMs: r?.total_ms ?? null,
      joined: !!r,
      status: a?.status ?? null,
      source: a?.source ?? null,
    };
  });
  rows.sort(
    (x, y) => (x.rank ?? 1e9) - (y.rank ?? 1e9) || x.fullName.localeCompare(y.fullName, 'sk'),
  );

  const joined = rows.filter((r) => r.joined);
  const participantsCount = joined.length;
  let hardest: { position: number; text: string; correctPct: number } | null = null;
  if (participantsCount > 0) {
    s.question_ids.forEach((qid, i) => {
      const correct = (answers.data ?? []).filter(
        (a) => a.question_id === qid && a.is_correct,
      ).length;
      const pct = Math.round((correct / participantsCount) * 100);
      if (!hardest || pct < hardest.correctPct) {
        hardest = {
          position: i + 1,
          text: questions.data?.find((q) => q.id === qid)?.text ?? '',
          correctPct: pct,
        };
      }
    });
  }

  return {
    session: { id: s.id, status: s.status, endedAt: s.ended_at, resultsReady: s.results_ready },
    rows,
    stats: {
      present: rows.filter((r) => r.status === 'present').length,
      groupSize: rows.length,
      averagePct: participantsCount
        ? Math.round(joined.reduce((n, r) => n + (r.scorePct ?? 0), 0) / participantsCount)
        : null,
      hardest: hardest as { position: number; text: string; correctPct: number } | null,
    },
  };
}

/** Teacher override from T6 (logged by the attendance_audit trigger). */
export async function overrideAttendance(
  lessonId: string,
  userId: string,
  status: AttendanceStatus,
) {
  const supabase = await createClient();
  const { error } = await supabase
    .from('attendance')
    .upsert({ lesson_id: lessonId, user_id: userId, status, source: 'override' });
  if (error) throw error;
}

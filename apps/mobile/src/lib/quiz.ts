import {
  parseJoinCode,
  studentQuizStateSchema,
  type JoinError,
  type StudentQuizState,
} from '@dochadzka/shared/schemas';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getDeviceId } from './device';
import { supabase } from './supabase';

export type JoinResult =
  { ok: true; sessionId: string } | { ok: false; error: JoinError | 'network' };

export { parseJoinCode };

export async function joinQuiz(code: string): Promise<JoinResult> {
  const device = await getDeviceId();
  const { data, error } = await supabase.rpc('join_quiz', { p_code: code, p_device: device });
  if (error) return { ok: false, error: 'network' };
  const r = data as { session_id?: string; error?: JoinError };
  return r.session_id
    ? { ok: true, sessionId: r.session_id }
    : { ok: false, error: r.error ?? 'invalid_code' };
}

export type LiveSession = { id: string; status: 'lobby' | 'running'; subject: string | null };

/** Live session of one of the student's lessons right now (the "Kvíz práve beží" banner / suggestion). */
export async function findLiveSession(): Promise<LiveSession | null> {
  const { data } = await supabase
    .from('quiz_sessions')
    .select('id, status, lessons(subjects(name))')
    .in('status', ['lobby', 'running'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<{
      id: string;
      status: 'lobby' | 'running';
      lessons: { subjects: { name: string } | null } | null;
    }>();
  return data
    ? { id: data.id, status: data.status, subject: data.lessons?.subjects?.name ?? null }
    : null;
}

const POLL_MS = 2000;

/**
 * Student's view of a running quiz. Realtime on the session row tells us when the teacher starts,
 * pauses or the question advances; polling every 2 s is the fallback and also ticks deadlines.
 */
export function useQuizState(sessionId: string) {
  const [state, setState] = useState<StudentQuizState | null>(null);
  const [receivedAt, setReceivedAt] = useState(0);
  const [error, setError] = useState<'not_participant' | 'network' | null>(null);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const { data, error: rpcError } = await supabase.rpc('student_quiz_state', {
      p_session: sessionId,
    });
    inFlight.current = false;
    if (rpcError) {
      setError(rpcError.message.includes('not_participant') ? 'not_participant' : 'network');
      return;
    }
    const parsed = studentQuizStateSchema.safeParse(data);
    if (!parsed.success) {
      setError('network');
      return;
    }
    setError(null);
    setState(parsed.data);
    setReceivedAt(Date.now());
  }, [sessionId]);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => void refresh(), POLL_MS);
    const channel = supabase
      .channel(`quiz:${sessionId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'quiz_sessions', filter: `id=eq.${sessionId}` },
        () => void refresh(),
      )
      .subscribe();
    const app = AppState.addEventListener('change', (s) => s === 'active' && void refresh());
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      app.remove();
      void supabase.removeChannel(channel);
    };
  }, [sessionId, refresh]);

  return { state, receivedAt, error, refresh };
}

export type SubmitError =
  | 'not_participant'
  | 'not_running'
  | 'too_late'
  | 'wrong_question'
  | 'invalid_choice'
  | 'already_answered'
  | 'network';

export async function submitAnswer(sessionId: string, questionId: string, choice: number) {
  const { data, error } = await supabase.rpc('submit_answer', {
    p_session: sessionId,
    p_question: questionId,
    p_choice: choice,
  });
  if (error) return { ok: false as const, error: 'network' as const };
  const r = data as { ok?: boolean; error?: SubmitError };
  return r.ok ? { ok: true as const } : { ok: false as const, error: r.error ?? 'network' };
}

export type ReviewItem = {
  questionId: string;
  text: string;
  options: string[];
  correctIndex: number | null;
  chosenIndex: number | null;
  isCorrect: boolean;
};

export type QuizResult = {
  lessonId: string;
  correct: number;
  total: number;
  scorePct: number;
  points: number;
  rank: number;
  participants: number;
  passed: boolean;
  status: 'present' | 'absent' | 'excused' | null;
  threshold: number;
  streak: number;
  review: ReviewItem[];
};

/** S5 — own result, attendance, streak and answer review (keys become readable after the quiz). */
export async function loadResult(sessionId: string, userId: string): Promise<QuizResult | null> {
  const { data: s } = await supabase
    .from('quiz_sessions')
    .select('lesson_id, question_ids, settings')
    .eq('id', sessionId)
    .maybeSingle<{
      lesson_id: string;
      question_ids: string[];
      settings: { pass_threshold: number };
    }>();
  if (!s) return null;

  const [result, attendance, gamification, answers, questions, keys, state] = await Promise.all([
    supabase
      .from('quiz_results')
      .select('correct, total, score_pct, points, rank, passed')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .maybeSingle<{
        correct: number;
        total: number;
        score_pct: number;
        points: number;
        rank: number;
        passed: boolean;
      }>(),
    supabase
      .from('attendance')
      .select('status')
      .eq('lesson_id', s.lesson_id)
      .eq('user_id', userId)
      .maybeSingle<{ status: 'present' | 'absent' | 'excused' }>(),
    supabase
      .from('gamification')
      .select('streak_current')
      .eq('user_id', userId)
      .maybeSingle<{ streak_current: number }>(),
    supabase
      .from('answers')
      .select('question_id, chosen_index, is_correct')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .returns<{ question_id: string; chosen_index: number; is_correct: boolean }[]>(),
    supabase
      .from('questions')
      .select('id, text, options')
      .in('id', s.question_ids)
      .returns<{ id: string; text: string; options: string[] }[]>(),
    supabase
      .from('question_keys')
      .select('question_id, correct_index')
      .in('question_id', s.question_ids)
      .returns<{ question_id: string; correct_index: number }[]>(),
    supabase.rpc('student_quiz_state', { p_session: sessionId }),
  ]);
  if (!result.data) return null;

  const answerBy = new Map((answers.data ?? []).map((a) => [a.question_id, a]));
  const keyBy = new Map((keys.data ?? []).map((k) => [k.question_id, k.correct_index]));
  const questionBy = new Map((questions.data ?? []).map((q) => [q.id, q]));
  const parsedState = studentQuizStateSchema.safeParse(state.data);

  return {
    lessonId: s.lesson_id,
    correct: result.data.correct,
    total: result.data.total,
    scorePct: result.data.score_pct,
    points: result.data.points,
    rank: result.data.rank,
    participants: parsedState.success ? parsedState.data.participants : 0,
    passed: result.data.passed,
    status: attendance.data?.status ?? null,
    threshold: Math.round(s.settings.pass_threshold * 100),
    streak: gamification.data?.streak_current ?? 0,
    review: s.question_ids.flatMap((id) => {
      const q = questionBy.get(id);
      if (!q) return [];
      const a = answerBy.get(id);
      return [
        {
          questionId: id,
          text: q.text,
          options: q.options,
          correctIndex: keyBy.get(id) ?? null,
          chosenIndex: a?.chosen_index ?? null,
          isCorrect: a?.is_correct ?? false,
        },
      ];
    }),
  };
}

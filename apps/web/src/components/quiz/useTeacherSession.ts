'use client';
import { useEffect, useRef, useState } from 'react';
import { teacherSessionStateSchema, type TeacherSessionState } from '@dochadzka/shared/schemas';
import { createClient } from '@/lib/supabase/client';
import { finalizeAction } from '@/app/(teacher)/app/lessons/[id]/quiz-actions';

const POLL_MS = 1000;

/**
 * Polls teacher_session_state every second. The call also advances the session on the server
 * (deadlines), so an open teacher page or projector keeps the quiz moving. When the quiz ends,
 * results are scored once via the server action.
 */
export function useTeacherSession(sessionId: string, initial: TeacherSessionState) {
  const [state, setState] = useState(initial);
  const [receivedAt, setReceivedAt] = useState(() => Date.now());
  const [offline, setOffline] = useState(false);
  const finalizing = useRef(false);

  useEffect(() => {
    const supabase = createClient();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      const { data, error } = await supabase.rpc('teacher_session_state', { p_session: sessionId });
      if (stopped) return;
      const parsed = error ? null : teacherSessionStateSchema.safeParse(data);
      if (parsed?.success) {
        setState(parsed.data);
        setReceivedAt(Date.now());
        setOffline(false);
        if (
          parsed.data.status === 'finished' &&
          !parsed.data.results_ready &&
          !finalizing.current
        ) {
          finalizing.current = true;
          void finalizeAction(sessionId).finally(() => (finalizing.current = false));
        }
      } else {
        setOffline(true);
      }
      timer = setTimeout(poll, POLL_MS);
    };
    timer = setTimeout(poll, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [sessionId]);

  return { state, receivedAt, offline };
}

/** Re-renders every `ms` and returns Date.now() — for countdowns. */
export function useNow(ms = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

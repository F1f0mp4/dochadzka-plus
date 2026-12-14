'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { z } from 'zod';
import { ATTENDANCE_STATUSES } from '@dochadzka/shared';
import { requireTeacher } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { dispatchPush } from '@/server/push';
import { setApproved } from '@/server/questions';
import {
  finalizeResults,
  getPodium,
  openSession,
  overrideAttendance,
  type SessionAction,
} from '@/server/quiz';

// Any 8-4-4-4-12 hex id: Postgres accepts ids that are not RFC 4122 UUIDs (the seed derives them with md5()).
const uuid = z.guid();
const ACTIONS: SessionAction[] = [
  'start',
  'pause',
  'resume',
  'next',
  'finish',
  'podium',
  'names_on',
  'names_off',
  'confirm',
];

/** "Začať hodinu" / "Schváliť a spustiť kvíz": open the lobby and go to the live page (T5). */
export async function startQuizAction(lessonId: string, approveFirst = false) {
  await requireTeacher();
  if (!uuid.safeParse(lessonId).success) return { ok: false as const, error: 'failed' as const };
  if (approveFirst) await setApproved(lessonId, 'all', true);
  const result = await openSession(lessonId);
  if (!result.ok) return result;
  revalidatePath('/app');
  redirect(`/app/lessons/${lessonId}/live`);
}

export async function controlAction(sessionId: string, action: SessionAction) {
  await requireTeacher();
  if (!uuid.safeParse(sessionId).success || !ACTIONS.includes(action))
    return { ok: false as const };
  const supabase = await createClient();
  const { error } = await supabase.rpc('control_quiz_session', {
    p_session: sessionId,
    p_action: action,
  });
  if (error) return { ok: false as const };
  // Triggers queued "quiz started" / "attendance below minimum" pushes; send them after responding.
  if (action === 'start' || action === 'confirm') {
    after(() => dispatchPush().catch((e) => console.error('push dispatch failed', e)));
  }
  if (action === 'confirm' || action === 'finish') revalidatePath('/app', 'layout');
  return { ok: true as const };
}

export async function finalizeAction(sessionId: string) {
  await requireTeacher();
  if (!uuid.safeParse(sessionId).success) return { ok: false as const };
  const ok = await finalizeResults(sessionId);
  if (ok) revalidatePath('/app', 'layout');
  return { ok };
}

export async function podiumAction(sessionId: string) {
  await requireTeacher();
  if (!uuid.safeParse(sessionId).success) return null;
  return getPodium(sessionId);
}

export async function overrideAction(lessonId: string, userId: string, status: string) {
  await requireTeacher();
  const parsed = z.enum(ATTENDANCE_STATUSES).safeParse(status);
  if (!uuid.safeParse(lessonId).success || !uuid.safeParse(userId).success || !parsed.success) {
    return { ok: false as const };
  }
  try {
    await overrideAttendance(lessonId, userId, parsed.data);
  } catch (e) {
    console.error('attendance override failed', e);
    return { ok: false as const };
  }
  revalidatePath(`/app/lessons/${lessonId}/results`);
  return { ok: true as const };
}

import 'server-only';
import { createHash } from 'node:crypto';
import { DEMO_ACCOUNTS, type DemoRole } from '@dochadzka/shared/demo';
import { createClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { supabaseEnv } from '@/lib/env';

/**
 * Sandboxed demo accounts (a teacher and a student), shown on the landing page. Enabled with
 * DEMO_LOGIN=true. The database side (own demo class, frozen credentials, reset) lives in
 * supabase/migrations/20261215000000_demo_sandbox.sql; this module rebuilds the sandbox, signs in
 * and keeps demo users on the free offline AI providers.
 */
export type DemoSession = { access_token: string; refresh_token: string };
export type DemoResult =
  { ok: true; session: DemoSession } | { ok: false; error: 'disabled' | 'failed' };

export function demoEnabled(env: Record<string, string | undefined> = process.env) {
  return env.DEMO_LOGIN === 'true';
}

/** Postgres `md5(text)::uuid`, used for the sandbox's deterministic ids. */
export function md5Uuid(text: string) {
  const h = createHash('md5').update(text).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Every lesson id the reset can create: 2 subjects × days −3…+3. */
export function demoLessonIds() {
  const ids: string[] = [];
  for (const idx of [0, 1])
    for (let d = -3; d <= 3; d++) ids.push(md5Uuid(`demo-lesson-${idx}-${d}`));
  return ids;
}

/**
 * Restores the demo accounts and, when `force` or the data is stale, rebuilds the demo class.
 * Files uploaded by visitors (slides, audio) are removed together with the data.
 */
export async function resetDemoSandbox(force = false) {
  const admin = createAdminClient();
  if (!admin) throw new Error('SUPABASE_SECRET_KEY is not set');
  const { data, error } = await admin.rpc('reset_demo_sandbox', {
    p_teacher_email: DEMO_ACCOUNTS.teacher.email,
    p_student_email: DEMO_ACCOUNTS.student.email,
    p_password: DEMO_ACCOUNTS.teacher.password,
    p_force: force,
  });
  if (error) throw error;
  const result = data as { reset: boolean; last_reset_at: string };
  if (result.reset) await removeDemoFiles(admin);
  return result;
}

async function removeDemoFiles(admin: NonNullable<ReturnType<typeof createAdminClient>>) {
  for (const bucket of ['slides', 'audio']) {
    for (const lessonId of demoLessonIds()) {
      const { data } = await admin.storage.from(bucket).list(lessonId, { limit: 1000 });
      if (data?.length) {
        await admin.storage.from(bucket).remove(data.map((f) => `${lessonId}/${f.name}`));
      }
    }
  }
}

/** Signs in as a demo account on the server and returns the session tokens for the browser. */
export async function createDemoSession(role: DemoRole): Promise<DemoResult> {
  if (!demoEnabled()) return { ok: false, error: 'disabled' };
  const pub = supabaseEnv();
  if (!createAdminClient() || !pub) return { ok: false, error: 'disabled' };
  try {
    await resetDemoSandbox(false);
    const anon = createClient(pub.url, pub.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await anon.auth.signInWithPassword(DEMO_ACCOUNTS[role]);
    if (error || !data.session) throw error ?? new Error('no session');
    const { access_token, refresh_token } = data.session;
    return { ok: true, session: { access_token, refresh_token } };
  } catch (e) {
    console.error('demo sign-in failed', e);
    return { ok: false, error: 'failed' };
  }
}

/** Whether the signed-in user is a demo account (profiles.is_demo, set only by the reset). */
export async function isDemoUser(): Promise<boolean> {
  const supabase = await createServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return false;
  const { data } = await supabase.from('profiles').select('is_demo').eq('id', userId).single();
  return data?.is_demo === true;
}

/** Provider settings for AI calls: demo users always get the offline mock generator and STT. */
export async function providerEnv(): Promise<Record<string, string | undefined>> {
  return (await isDemoUser())
    ? { ...process.env, AI_PROVIDER: 'mock', STT_PROVIDER: 'mock' }
    : process.env;
}

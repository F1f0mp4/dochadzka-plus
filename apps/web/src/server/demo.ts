import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { supabaseEnv } from '@/lib/env';

/**
 * "Vyskúšať ako študent": a shared demo student for people trying the student web app (/student).
 * Enabled with DEMO_LOGIN=true. No password exists anywhere: the server makes a one-time sign-in
 * link for the demo account with the secret key and exchanges it for a session right away.
 */
export const DEMO_DEFAULTS = {
  email: 'demo@student.dochadzka.test',
  groupName: '1AI',
  fullName: 'Demo študent',
  nickname: 'Demo',
};

export type DemoSession = { access_token: string; refresh_token: string };
export type DemoResult =
  { ok: true; session: DemoSession } | { ok: false; error: 'disabled' | 'failed' };

export function demoEnabled(env: Record<string, string | undefined> = process.env) {
  return env.DEMO_LOGIN === 'true';
}

export async function createDemoSession(): Promise<DemoResult> {
  if (!demoEnabled()) return { ok: false, error: 'disabled' };
  const admin = createAdminClient();
  const pub = supabaseEnv();
  if (!admin || !pub) return { ok: false, error: 'disabled' };

  const email = process.env.DEMO_STUDENT_EMAIL || DEMO_DEFAULTS.email;
  const groupName = process.env.DEMO_GROUP_NAME || DEMO_DEFAULTS.groupName;

  try {
    // 1. The account (the profile is created by a trigger, always as a student).
    const created = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: DEMO_DEFAULTS.fullName },
    });
    if (created.error && created.error.code !== 'email_exists') throw created.error;

    // 2. A one-time link, exchanged for a session on the server (no email is sent).
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    if (link.error) throw link.error;
    const anon = createClient(pub.url, pub.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const verified = await anon.auth.verifyOtp({
      token_hash: link.data.properties.hashed_token,
      type: 'magiclink',
    });
    if (verified.error || !verified.data.session) throw verified.error ?? new Error('no session');
    const userId = verified.data.session.user.id;

    // 3. Skip onboarding and put the account in the demo groups so it sees lessons and quizzes.
    const { error: profileError } = await admin
      .from('profiles')
      .update({ nickname: DEMO_DEFAULTS.nickname, full_name: DEMO_DEFAULTS.fullName })
      .eq('id', userId)
      .is('nickname', null);
    if (profileError) throw profileError;
    const { data: groups, error: groupsError } = await admin
      .from('groups')
      .select('id')
      .eq('name', groupName);
    if (groupsError) throw groupsError;
    if (groups.length) {
      const { error } = await admin.from('group_members').upsert(
        groups.map((g) => ({ group_id: g.id, user_id: userId })),
        { onConflict: 'group_id,user_id', ignoreDuplicates: true },
      );
      if (error) throw error;
    }

    const { access_token, refresh_token } = verified.data.session;
    return { ok: true, session: { access_token, refresh_token } };
  } catch (e) {
    console.error('demo sign-in failed', e);
    return { ok: false, error: 'failed' };
  }
}

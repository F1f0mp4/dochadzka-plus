import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabaseEnv } from '@/lib/env';

/**
 * Client with the secret key: bypasses RLS. Only for jobs that must read data no signed-in user may
 * see (push tokens and the push outbox). Returns null when SUPABASE_SECRET_KEY is not set.
 */
export function createAdminClient(): SupabaseClient | null {
  const env = supabaseEnv();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!env || !secret) return null;
  return createClient(env.url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

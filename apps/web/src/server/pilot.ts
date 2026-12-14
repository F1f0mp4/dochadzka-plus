import 'server-only';
import { pilotRequestSchema } from '@dochadzka/shared/schemas';
import { supabaseEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export type PilotField = 'name' | 'faculty' | 'email' | 'message';

export type PilotOutcome =
  | { ok: true }
  | { ok: false; error: 'invalid'; fields: PilotField[] }
  | { ok: false; error: 'failed' };

const FIELDS: readonly PilotField[] = ['name', 'faculty', 'email', 'message'];

/**
 * Validates and stores a landing-page pilot request. The table accepts inserts from anyone
 * and is readable only with the secret key (RLS), so no select follows the insert.
 */
export async function submitPilotRequest(input: Record<string, unknown>): Promise<PilotOutcome> {
  const parsed = pilotRequestSchema.safeParse(input);
  if (!parsed.success) {
    const fields = new Set<PilotField>();
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === 'string' && (FIELDS as readonly string[]).includes(key)) {
        fields.add(key as PilotField);
      }
    }
    return { ok: false, error: 'invalid', fields: [...fields] };
  }
  if (!supabaseEnv()) return { ok: false, error: 'failed' };

  const supabase = await createClient();
  const { error } = await supabase.from('pilot_requests').insert(parsed.data);
  if (error) {
    console.error('pilot request insert failed', error.code);
    return { ok: false, error: 'failed' };
  }
  return { ok: true };
}

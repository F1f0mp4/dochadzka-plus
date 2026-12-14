import 'server-only';
import { createClient } from '@/lib/supabase/server';

/** Puts the signed-in non-teacher on the teacher waitlist (idempotent; teachers are skipped). */
export async function joinTeacherWaitlist(): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('request_teacher_access');
  if (error) throw new Error(`request_teacher_access: ${error.message}`);
}

import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { Profile } from '@dochadzka/shared';
import { createClient } from '@/lib/supabase/server';

/** Current user's profile, or null when signed out. Cached per request. */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const { data } = await supabase
    .from('profiles')
    .select(
      'id, email, full_name, role, isic_number, nickname, locale, show_real_name, notifications_enabled',
    )
    .eq('id', userId)
    .single();
  return (data as Profile | null) ?? null;
});

/** Teacher area guard: signed-out → /login, everyone else without the teacher role → /waitlist. */
export async function requireTeacher(): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect('/login');
  if (profile.role !== 'teacher' && profile.role !== 'admin') redirect('/waitlist');
  return profile;
}

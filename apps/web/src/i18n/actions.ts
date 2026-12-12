'use server';
import { isLocale } from '@dochadzka/shared/i18n';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { supabaseEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import { LOCALE_COOKIE } from './request';

export async function setLocale(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  });
  // Remember the choice on the profile too (used by the mobile app and notifications).
  if (supabaseEnv()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const id = data?.claims?.sub;
    if (id) await supabase.from('profiles').update({ locale }).eq('id', id);
  }
  revalidatePath('/', 'layout');
}

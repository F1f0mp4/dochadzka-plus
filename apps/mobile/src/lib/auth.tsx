import type { Session } from '@supabase/supabase-js';
import type { Profile } from '@dochadzka/shared';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { cancelLessonReminders, unregisterPushToken } from './notifications';
import { supabase, supabaseConfigured } from './supabase';

interface AuthState {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/**
 * The landing page's student demo button opens /student?demo=1 (web build with the demo enabled).
 * Read once when the bundle loads, before any redirect drops the query; the session is adopted
 * before the first getSession, so routing sees the demo student right away.
 */
let demoFromUrl =
  Platform.OS === 'web' &&
  process.env.EXPO_PUBLIC_DEMO_LOGIN === 'true' &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('demo');

async function adoptDemoSession() {
  if (!demoFromUrl) return;
  demoFromUrl = false;
  const url = new URL(window.location.href);
  url.searchParams.delete('demo');
  window.history.replaceState(window.history.state, '', url.toString());
  try {
    // Someone already signed in (also after a reload, when the router puts the query back) stays.
    const { data } = await supabase.auth.getSession();
    if (data.session) return;
    const res = await fetch('/api/demo-login', { method: 'POST' });
    if (res.ok) await supabase.auth.setSession(await res.json());
  } catch {
    // Falls back to the sign-in screen, which has the demo button too.
  }
}

const PROFILE_COLUMNS =
  'id, email, full_name, role, isic_number, nickname, locale, show_real_name, notifications_enabled';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(supabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null);
      return;
    }
    const { data } = await supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', s.user.id)
      .single();
    setProfile((data as Profile | null) ?? null);
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return;
    let active = true;
    adoptDemoSession()
      .then(() => supabase.auth.getSession())
      .then(async ({ data }) => {
        if (!active) return;
        setSession(data.session);
        await loadProfile(data.session);
        if (active) setLoading(false);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // Defer: calling Supabase inside the callback can deadlock the auth lock.
      setTimeout(() => void loadProfile(s), 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value: AuthState = {
    loading,
    session,
    profile,
    refreshProfile: () => loadProfile(session),
    signOut: async () => {
      // While still signed in: forget this device's push token and the scheduled reminders.
      await Promise.all([unregisterPushToken(), cancelLessonReminders()]).catch(() => undefined);
      await supabase.auth.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

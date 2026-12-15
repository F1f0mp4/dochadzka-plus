'use client';
import { universityEmailSchema } from '@dochadzka/shared/schemas';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { btn, input } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type Mode = 'password' | 'code';
const MIN_PASSWORD = 8;

/**
 * T1 sign-in. Two ways that work without a link landing in the same browser:
 * - email + password (sign in or create an account), no email needed when confirmations are off;
 * - a 6-digit code sent by email, typed here (the email may also contain a link, which still works).
 */
export function LoginForm({ next, ssoAvailable }: { next: string; ssoAvailable: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('password');
  const [signUp, setSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const done = () => {
    router.replace(next);
    router.refresh();
  };

  const validEmail = () => {
    const value = email.trim();
    if (!universityEmailSchema.safeParse(value).success) {
      setError(t('auth.invalidEmail'));
      return null;
    }
    return value;
  };

  async function submitPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const value = validEmail();
    const password = String(new FormData(e.currentTarget).get('password') ?? '');
    if (!value) return;
    if (password.length < MIN_PASSWORD) return setError(t('auth.invalidPassword'));
    setBusy(true);
    const supabase = createClient();
    if (signUp) {
      const redirect = new URL('/auth/callback', window.location.origin);
      redirect.searchParams.set('next', next);
      const { data, error: err } = await supabase.auth.signUp({
        email: value,
        password,
        options: { emailRedirectTo: redirect.toString() },
      });
      setBusy(false);
      if (err) return setError(t('auth.requestFailed', { message: err.message }));
      if (data.session) return done();
      setSignUp(false);
      return setNotice(t('auth.confirmEmail', { email: value }));
    }
    const { error: err } = await supabase.auth.signInWithPassword({ email: value, password });
    setBusy(false);
    if (err) {
      return setError(
        err.code === 'invalid_credentials'
          ? t('auth.wrongCredentials')
          : t('auth.requestFailed', { message: err.message }),
      );
    }
    done();
  }

  async function sendCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const value = validEmail();
    if (!value) return;
    setBusy(true);
    const redirect = new URL('/auth/callback', window.location.origin);
    redirect.searchParams.set('next', next);
    const { error: err } = await createClient().auth.signInWithOtp({
      email: value,
      options: { emailRedirectTo: redirect.toString() },
    });
    setBusy(false);
    if (err) return setError(t('auth.requestFailed', { message: err.message }));
    setCodeSentTo(value);
  }

  async function verifyCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const token = String(new FormData(e.currentTarget).get('code') ?? '').replace(/\s/g, '');
    if (!/^\d{6,10}$/.test(token) || !codeSentTo) return setError(t('auth.invalidCode'));
    setBusy(true);
    const { error: err } = await createClient().auth.verifyOtp({
      email: codeSentTo,
      token,
      type: 'email',
    });
    setBusy(false);
    if (err) return setError(t('auth.invalidCode'));
    done();
  }

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
    setNotice(null);
    setCodeSentTo(null);
  };

  const errorBox = error && (
    <p id="login-error" role="alert" className="text-sm font-medium text-danger">
      {error}
    </p>
  );
  const describedBy = error ? 'login-error' : undefined;

  return (
    <div className="mt-6 space-y-6">
      <div
        role="radiogroup"
        className="flex gap-1 rounded-full border border-hairline-strong p-0.5"
      >
        {(['password', 'code'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => switchMode(m)}
            className={`min-h-10 flex-1 rounded-full text-sm font-medium transition-colors duration-200 ${
              mode === m ? 'bg-ink text-paper' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {m === 'password' ? t('auth.modePassword') : t('auth.modeCode')}
          </button>
        ))}
      </div>

      {notice && (
        <p
          role="status"
          className="rounded-card border border-success/25 bg-success-soft px-3 py-3 text-sm font-medium text-success"
        >
          {notice}
        </p>
      )}

      {mode === 'password' ? (
        <form onSubmit={submitPassword} className="space-y-3" noValidate>
          <label htmlFor="email" className="block text-sm font-semibold">
            {t('auth.emailLabel')}
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('auth.emailPlaceholder')}
            className={input}
            aria-describedby={describedBy}
          />
          <label htmlFor="password" className="block text-sm font-semibold">
            {t('auth.passwordLabel')}
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={signUp ? 'new-password' : 'current-password'}
            required
            minLength={MIN_PASSWORD}
            className={input}
            aria-describedby={signUp ? 'password-hint' : describedBy}
          />
          {signUp && (
            <p id="password-hint" className="text-xs text-text-secondary">
              {t('auth.passwordHint')}
            </p>
          )}
          {errorBox}
          <button type="submit" className={`${btn.primary} w-full`} disabled={busy}>
            {busy ? t('common.loading') : signUp ? t('auth.signUp') : t('auth.signIn')}
          </button>
          <button
            type="button"
            className={`${btn.ghost} w-full`}
            onClick={() => {
              setSignUp((v) => !v);
              setError(null);
            }}
          >
            {signUp ? t('auth.toSignIn') : t('auth.toSignUp')}
          </button>
        </form>
      ) : codeSentTo ? (
        <form onSubmit={verifyCode} className="space-y-3" noValidate>
          <p role="status" className="text-sm text-text-secondary">
            {t('auth.sent', { email: codeSentTo })}
          </p>
          <label htmlFor="code" className="block text-sm font-semibold">
            {t('auth.codeLabel')}
          </label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={10}
            required
            className={`${input} font-mono text-2xl tracking-[0.4em]`}
            aria-describedby={describedBy}
          />
          {errorBox}
          <button type="submit" className={`${btn.primary} w-full`} disabled={busy}>
            {busy ? t('common.loading') : t('auth.verify')}
          </button>
          <button
            type="button"
            className={`${btn.ghost} w-full`}
            onClick={() => switchMode('code')}
          >
            {t('auth.otherEmail')}
          </button>
        </form>
      ) : (
        <form onSubmit={sendCode} className="space-y-3" noValidate>
          <label htmlFor="email" className="block text-sm font-semibold">
            {t('auth.emailLabel')}
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('auth.emailPlaceholder')}
            className={input}
            aria-describedby={describedBy}
          />
          {errorBox}
          <button type="submit" className={`${btn.primary} w-full`} disabled={busy}>
            {busy ? t('common.loading') : t('auth.submit')}
          </button>
        </form>
      )}

      <button
        type="button"
        className={`${btn.secondary} w-full`}
        disabled={!ssoAvailable}
        aria-describedby="sso-note"
      >
        {t('auth.ssoButton')}
      </button>
      {!ssoAvailable && (
        <p id="sso-note" className="-mt-4 text-center text-xs text-text-secondary">
          {t('auth.ssoUnavailable')}
        </p>
      )}
    </div>
  );
}

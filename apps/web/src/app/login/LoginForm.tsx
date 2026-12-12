'use client';
import { universityEmailSchema } from '@dochadzka/shared/schemas';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { btn, input } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type State =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'sent'; email: string }
  | { kind: 'error'; message: string };

export function LoginForm({
  next,
  devLogin,
  ssoAvailable,
}: {
  next: string;
  devLogin: boolean;
  ssoAvailable: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'idle' });

  async function sendLink(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
    if (!universityEmailSchema.safeParse(email).success) {
      setState({ kind: 'error', message: t('auth.invalidEmail') });
      return;
    }
    setState({ kind: 'sending' });
    const redirect = new URL('/auth/callback', window.location.origin);
    redirect.searchParams.set('next', next);
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirect.toString() },
    });
    if (error) {
      setState({ kind: 'error', message: t('auth.requestFailed', { message: error.message }) });
      return;
    }
    setState({ kind: 'sent', email });
  }

  async function devSignIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState({ kind: 'sending' });
    const { error } = await createClient().auth.signInWithPassword({
      email: String(form.get('devEmail') ?? ''),
      password: String(form.get('devPassword') ?? ''),
    });
    if (error) {
      setState({ kind: 'error', message: t('auth.requestFailed', { message: error.message }) });
      return;
    }
    router.replace(next);
    router.refresh();
  }

  if (state.kind === 'sent') {
    return (
      <p
        role="status"
        className="mt-6 rounded-button bg-success-soft px-3 py-3 text-sm font-medium text-success"
      >
        {t('auth.sent', { email: state.email })}
      </p>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      <form onSubmit={sendLink} className="space-y-3" noValidate>
        <label htmlFor="email" className="block text-sm font-semibold">
          {t('auth.emailLabel')}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={t('auth.emailPlaceholder')}
          className={input}
          aria-describedby={state.kind === 'error' ? 'login-error' : undefined}
        />
        {state.kind === 'error' && (
          <p id="login-error" role="alert" className="text-sm font-medium text-danger">
            {state.message}
          </p>
        )}
        <button
          type="submit"
          className={`${btn.primary} w-full`}
          disabled={state.kind === 'sending'}
        >
          {state.kind === 'sending' ? t('common.loading') : t('auth.submit')}
        </button>
      </form>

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

      {devLogin && (
        <details className="rounded-button border border-dashed border-input-border p-3">
          <summary className="cursor-pointer text-sm font-semibold text-text-secondary">
            {t('auth.devLogin')}
          </summary>
          <form onSubmit={devSignIn} className="mt-3 space-y-2">
            <label htmlFor="devEmail" className="block text-sm font-medium">
              {t('auth.emailLabel')}
            </label>
            <input
              id="devEmail"
              name="devEmail"
              type="email"
              defaultValue="ucitel@dochadzka.test"
              className={input}
            />
            <label htmlFor="devPassword" className="block text-sm font-medium">
              {t('auth.devPassword')}
            </label>
            <input id="devPassword" name="devPassword" type="password" className={input} />
            <button type="submit" className={`${btn.secondary} w-full`}>
              {t('auth.devSubmit')}
            </button>
          </form>
        </details>
      )}
    </div>
  );
}

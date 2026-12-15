import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthShell } from '@/components/AuthShell';
import { supabaseEnv } from '@/lib/env';
import { stubSsoProvider } from '@/lib/sso';
import { LoginForm } from './LoginForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth');
  return { title: t('title') };
}

const ERRORS = ['teacherOnly', 'callbackError'] as const;

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const t = await getTranslations();
  const params = await searchParams;
  const errorParam = typeof params.error === 'string' ? params.error : undefined;
  const error = ERRORS.find((e) => e === errorParam);
  const next =
    typeof params.next === 'string' && params.next.startsWith('/') ? params.next : '/app';

  return (
    <AuthShell>
      <p className="flex items-center gap-3 font-mono text-[11px] font-medium tracking-wider text-ink-muted uppercase">
        <span>{t('brand.name')}</span>
        <span aria-hidden className="h-px w-10 bg-hairline-strong" />
      </p>
      <h1 className="mt-3 font-display text-[clamp(2.2rem,4vw,3rem)] leading-[1.02] font-semibold tracking-[-0.04em]">
        {t('auth.title')}
      </h1>
      <p className="mt-3 text-ink-muted">{t('auth.subtitle')}</p>
      {error && (
        <p
          role="alert"
          className="mt-5 rounded-card border border-danger/25 bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
        >
          {t(`auth.${error}`)}
        </p>
      )}
      {supabaseEnv() ? (
        <LoginForm next={next} ssoAvailable={stubSsoProvider.isAvailable()} />
      ) : (
        <p
          role="alert"
          className="mt-6 rounded-card border border-amber/40 bg-amber-soft px-3 py-2 text-sm text-on-amber-soft"
        >
          Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local.
        </p>
      )}
    </AuthShell>
  );
}

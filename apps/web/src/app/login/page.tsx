import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { devLoginEnabled, supabaseEnv } from '@/lib/env';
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
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <span className="font-heading text-xl font-bold">{t('brand.name')}</span>
          <LocaleSwitcher />
        </div>
        <div className="rounded-card-lg border border-border bg-surface p-8">
          <h1 className="text-3xl font-bold">{t('auth.title')}</h1>
          <p className="mt-2 text-text-secondary">{t('auth.subtitle')}</p>
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-button bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
            >
              {t(`auth.${error}`)}
            </p>
          )}
          {supabaseEnv() ? (
            <LoginForm
              next={next}
              devLogin={devLoginEnabled}
              ssoAvailable={stubSsoProvider.isAvailable()}
            />
          ) : (
            <p
              role="alert"
              className="mt-6 rounded-button bg-amber-soft px-3 py-2 text-sm text-on-amber-soft"
            >
              Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and
              NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

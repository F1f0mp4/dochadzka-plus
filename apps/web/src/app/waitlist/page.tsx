import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Clock, LogOut, Mail } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { btn } from '@/components/ui';
import { getProfile } from '@/lib/auth';
import { ACCESS_CONTACT_EMAIL } from '@/lib/contact';
import { joinTeacherWaitlist } from '@/server/waitlist';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('waitlist');
  return { title: t('title') };
}

/** Shown to any signed-in account without the teacher role; approval happens in Supabase. */
export default async function WaitlistPage() {
  const profile = await getProfile();
  if (!profile) redirect('/login?next=/app');
  if (profile.role === 'teacher' || profile.role === 'admin') redirect('/app');
  await joinTeacherWaitlist();
  const t = await getTranslations();

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <span className="font-heading text-xl font-bold">{t('brand.name')}</span>
          <LocaleSwitcher />
        </div>
        <div className="space-y-5 rounded-card-lg border border-border bg-surface p-8">
          <span className="flex size-12 items-center justify-center rounded-full bg-amber-soft text-on-amber-soft">
            <Clock size={24} aria-hidden="true" />
          </span>
          <h1 className="text-3xl font-bold">{t('waitlist.title')}</h1>
          <p className="text-text-secondary">{t('waitlist.body')}</p>
          <p className="flex gap-2 rounded-button bg-primary-soft px-3 py-3 text-sm">
            <Mail size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
            <span>
              {t.rich('waitlist.contact', {
                email: ACCESS_CONTACT_EMAIL,
                mail: (chunks) => (
                  <a
                    href={`mailto:${ACCESS_CONTACT_EMAIL}`}
                    className="font-semibold text-primary underline"
                  >
                    {chunks}
                  </a>
                ),
              })}
            </span>
          </p>
          <p className="text-sm text-text-secondary">
            {t('waitlist.signedInAs', { email: profile.email })}
          </p>
          <p className="text-sm text-text-secondary">{t('waitlist.student')}</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/app" className={btn.primary}>
              {t('waitlist.refresh')}
            </Link>
            <form action="/auth/signout" method="post">
              <button type="submit" className={btn.ghost}>
                <LogOut size={18} aria-hidden="true" />
                {t('common.logout')}
              </button>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}

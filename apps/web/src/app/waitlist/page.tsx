import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Clock, LogOut, Mail } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/AuthShell';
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
    <AuthShell>
      <div className="space-y-5">
        <span className="flex size-12 items-center justify-center rounded-full bg-lime text-ink">
          <Clock size={22} aria-hidden="true" />
        </span>
        <h1 className="font-display text-[clamp(2.2rem,4vw,3rem)] leading-[1.02] font-semibold tracking-[-0.04em]">
          {t('waitlist.title')}
        </h1>
        <p className="text-ink-muted">{t('waitlist.body')}</p>
        <p className="flex gap-3 rounded-card border border-hairline-strong bg-surface px-4 py-3 text-sm">
          <Mail size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>
            {t.rich('waitlist.contact', {
              email: ACCESS_CONTACT_EMAIL,
              mail: (chunks) => (
                <a
                  href={`mailto:${ACCESS_CONTACT_EMAIL}`}
                  className="font-medium underline decoration-hairline-strong underline-offset-4 hover:decoration-ink"
                >
                  {chunks}
                </a>
              ),
            })}
          </span>
        </p>
        <p className="font-mono text-xs text-ink-muted">
          {t('waitlist.signedInAs', { email: profile.email })}
        </p>
        <p className="text-sm text-ink-muted">{t('waitlist.student')}</p>
        <div className="flex flex-wrap gap-3 border-t border-hairline pt-5">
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
    </AuthShell>
  );
}

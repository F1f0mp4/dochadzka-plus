import { getTranslations } from 'next-intl/server';
import { LogOut } from 'lucide-react';
import Link from 'next/link';
import { requireTeacher } from '@/lib/auth';
import { Wordmark } from '@/components/brand';
import { SidebarNav } from './SidebarNav';

export default async function TeacherLayout({ children }: LayoutProps<'/app'>) {
  const profile = await requireTeacher();
  const t = await getTranslations();
  // Skip academic titles ("Ing.", "PhD.") so "Ing. Jana Kováčová, PhD." gives "JK".
  const initials = profile.full_name
    .replace(/,.*$/, '')
    .split(/\s+/)
    .filter((p) => p && !p.endsWith('.'))
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="on-dark l-grid-dark flex shrink-0 flex-col gap-6 bg-ink p-4 text-paper md:sticky md:top-0 md:h-screen md:w-64 md:p-5">
        <Link href="/app" aria-label={t('brand.name')} className="flex min-h-11 items-center px-2">
          <Wordmark brand={t('brand.name')} />
        </Link>
        <SidebarNav />
        <div className="mt-auto hidden flex-col gap-3 border-t border-paper/15 pt-5 md:flex">
          <div className="flex items-center gap-3 px-2">
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-lime font-display text-sm font-bold text-ink"
            >
              {initials}
            </span>
            <p className="min-w-0 truncate text-sm font-medium" title={profile.full_name}>
              {profile.full_name}
            </p>
          </div>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="flex min-h-11 w-full items-center gap-3 rounded-full px-3 text-sm text-paper/65 transition-colors hover:bg-paper/10 hover:text-paper"
            >
              <LogOut size={18} aria-hidden="true" />
              {t('common.logout')}
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-5 py-8 md:px-10 md:py-12">{children}</main>
    </div>
  );
}

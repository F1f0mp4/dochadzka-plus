import { getTranslations } from 'next-intl/server';
import { LogOut } from 'lucide-react';
import { requireTeacher } from '@/lib/auth';
import { btn } from '@/components/ui';
import { SidebarNav } from './SidebarNav';

export default async function TeacherLayout({ children }: LayoutProps<'/app'>) {
  const profile = await requireTeacher();
  const t = await getTranslations();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 border-b border-border bg-surface p-4 md:sticky md:top-0 md:h-screen md:w-60 md:border-r md:border-b-0 md:p-5">
        <span className="font-heading text-xl font-bold">{t('brand.name')}</span>
        <SidebarNav />
        <div className="mt-auto hidden flex-col gap-2 md:flex">
          <p className="truncate text-sm font-semibold" title={profile.full_name}>
            {profile.full_name}
          </p>
          <form action="/auth/signout" method="post">
            <button type="submit" className={`${btn.ghost} w-full justify-start`}>
              <LogOut size={18} aria-hidden="true" />
              {t('common.logout')}
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-5 py-6 md:px-10 md:py-8">{children}</main>
    </div>
  );
}

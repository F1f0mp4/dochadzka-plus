'use client';
import { CalendarCheck, CalendarDays, Presentation, Settings, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

const ITEMS: {
  href: string;
  key: 'today' | 'lessons' | 'attendance' | 'settings';
  icon: LucideIcon;
}[] = [
  { href: '/app', key: 'today', icon: CalendarDays },
  { href: '/app/lessons', key: 'lessons', icon: Presentation },
  { href: '/app/attendance', key: 'attendance', icon: CalendarCheck },
  { href: '/app/settings', key: 'settings', icon: Settings },
];

export function SidebarNav() {
  const t = useTranslations('teacher.nav');
  const pathname = usePathname();

  return (
    <nav aria-label={t('today')} className="flex gap-1 overflow-x-auto md:flex-col">
      {ITEMS.map(({ href, key, icon: Icon }) => {
        const active = href === '/app' ? pathname === '/app' : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-button px-3 text-sm font-semibold whitespace-nowrap ${
              active
                ? 'bg-primary-soft text-primary'
                : 'text-text-secondary hover:bg-bg hover:text-text'
            }`}
          >
            <Icon size={20} aria-hidden="true" />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}

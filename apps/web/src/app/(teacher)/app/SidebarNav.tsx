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
    <nav aria-label={t('today')} className="-mx-1 flex gap-1 overflow-x-auto px-1 md:flex-col">
      {ITEMS.map(({ href, key, icon: Icon }, i) => {
        const active = href === '/app' ? pathname === '/app' : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`group flex min-h-11 items-center gap-3 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors duration-200 ${
              active ? 'bg-paper text-ink' : 'text-paper/70 hover:bg-paper/10 hover:text-paper'
            }`}
          >
            <Icon size={18} aria-hidden="true" />
            <span className="flex-1">{t(key)}</span>
            <span
              aria-hidden
              className={`hidden font-mono text-[10px] tracking-wider md:inline ${active ? 'text-ink-muted' : 'text-paper/35'}`}
            >
              {String(i + 1).padStart(2, '0')}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

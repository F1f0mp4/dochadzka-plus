import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import type { LessonSummary } from '@/server/lessons';

/** Breadcrumb + lesson title + "Št 12. 11. · 9:00 – 10:30 · P8 · Skupina 1AI" line, as in the mockups. */
export async function LessonHeader({
  lesson,
  title,
  children,
}: {
  lesson: LessonSummary;
  title: string;
  children?: React.ReactNode;
}) {
  const t = await getTranslations();
  const format = await getFormatter();
  const start = new Date(lesson.starts_at);
  return (
    <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <nav aria-label="breadcrumb" className="text-sm text-text-secondary">
          <Link href="/app/lessons" className="hover:text-primary">
            {t('teacher.nav.lessons')}
          </Link>{' '}
          / {lesson.subject?.name}
        </nav>
        <h1 className="mt-1 text-3xl font-bold">{title}</h1>
        <p className="mt-1 text-text-secondary">
          {format.dateTime(start, { weekday: 'short', day: 'numeric', month: 'numeric' })} ·{' '}
          {format.dateTime(start, { timeStyle: 'short' })} –{' '}
          {format.dateTime(new Date(lesson.ends_at), { timeStyle: 'short' })} · {lesson.room} ·{' '}
          {t('teacher.prepare.group', { name: lesson.group?.name ?? '' })}
        </p>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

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
    <header className="mb-10 flex flex-col gap-6 border-b border-hairline pb-8 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <nav
          aria-label="breadcrumb"
          className="flex flex-wrap items-center gap-2 font-mono text-[11px] tracking-wider text-ink-muted uppercase"
        >
          <Link
            href="/app/lessons"
            className="underline decoration-hairline-strong underline-offset-4 hover:text-ink hover:decoration-ink"
          >
            {t('teacher.nav.lessons')}
          </Link>
          <span aria-hidden>/</span>
          <span>{lesson.subject?.name}</span>
        </nav>
        <h1 className="mt-3 font-display text-[clamp(2rem,3.6vw,3rem)] leading-[1.02] font-semibold tracking-[-0.04em]">
          {title}
        </h1>
        <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs tracking-wide text-ink-muted tabular-nums">
          <span>
            {format.dateTime(start, { weekday: 'short', day: 'numeric', month: 'numeric' })}
          </span>
          <span aria-hidden>·</span>
          <span>
            {format.dateTime(start, { timeStyle: 'short' })} –{' '}
            {format.dateTime(new Date(lesson.ends_at), { timeStyle: 'short' })}
          </span>
          <span aria-hidden>·</span>
          <span>{lesson.room}</span>
          <span aria-hidden>·</span>
          <span>{t('teacher.prepare.group', { name: lesson.group?.name ?? '' })}</span>
        </p>
      </div>
      {children && <div className="flex flex-wrap items-start gap-2">{children}</div>}
    </header>
  );
}

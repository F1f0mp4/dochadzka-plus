import type { Metadata } from 'next';
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { requireTeacher } from '@/lib/auth';
import { listLessons, partitionLessons, type LessonSummary } from '@/server/lessons';
import { LessonStatusChip } from '@/components/teacher/LessonStatusChip';
import { ArrowUpRight } from 'lucide-react';
import { PageHeader } from '@/components/brand';
import { card } from '@/components/ui';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.lessons');
  return { title: t('title') };
}

/** Hodiny — all of the teacher's lessons, upcoming first, each linking to its preparation (T3). */
export default async function LessonsPage() {
  const profile = await requireTeacher();
  const t = await getTranslations();
  const format = await getFormatter();
  const lessons = await listLessons(profile.id);
  const { upcoming, past } = partitionLessons(lessons);

  const list = (items: LessonSummary[]) => (
    <ul className="border-t border-ink">
      {items.map((l) => (
        <li key={l.id}>
          <Link
            href={`/app/lessons/${l.id}/prepare`}
            className="group flex flex-col gap-2 border-b border-hairline-strong px-1 py-5 transition-colors hover:bg-surface sm:flex-row sm:items-center sm:gap-6 sm:px-3"
          >
            <span className="w-40 shrink-0 font-mono text-xs tracking-wider text-ink-muted uppercase tabular-nums">
              {format.dateTime(new Date(l.starts_at), {
                weekday: 'short',
                day: 'numeric',
                month: 'numeric',
              })}{' '}
              {format.dateTime(new Date(l.starts_at), { timeStyle: 'short' })}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-lg font-semibold">
                {l.subject?.name} <span className="text-ink-muted">– {l.title}</span>
              </span>
              <span className="mt-0.5 block text-sm text-ink-muted">
                {t(`lessonType.${l.type}`)} · {l.room} · {l.group?.name} ·{' '}
                {t('teacher.lessons.questions', {
                  approved: l.approvedCount,
                  total: l.questionCount,
                })}
              </span>
            </span>
            <LessonStatusChip status={l.status} />
            <ArrowUpRight
              aria-hidden
              className="hidden size-4 text-ink-muted transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink sm:block"
            />
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader kicker={t('teacher.nav.lessons')} title={t('teacher.lessons.title')} />
      {lessons.length === 0 && (
        <p className={`${card} text-ink-muted`}>{t('teacher.lessons.empty')}</p>
      )}
      {upcoming.length > 0 && (
        <section aria-labelledby="upcoming" className="mb-12">
          <h2 id="upcoming" className="mb-4 font-display text-2xl font-semibold">
            {t('teacher.lessons.upcoming')}
          </h2>
          {list(upcoming)}
        </section>
      )}
      {past.length > 0 && (
        <section aria-labelledby="past">
          <h2 id="past" className="mb-4 font-display text-2xl font-semibold">
            {t('teacher.lessons.past')}
          </h2>
          {list(past)}
        </section>
      )}
    </div>
  );
}

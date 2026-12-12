import type { Metadata } from 'next';
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { requireTeacher } from '@/lib/auth';
import { listLessons, partitionLessons, type LessonSummary } from '@/server/lessons';
import { LessonStatusChip } from '@/components/teacher/LessonStatusChip';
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
    <ul className="divide-y divide-border overflow-hidden rounded-card-lg border border-border bg-surface">
      {items.map((l) => (
        <li key={l.id}>
          <Link
            href={`/app/lessons/${l.id}/prepare`}
            className="flex flex-col gap-2 px-5 py-4 hover:bg-bg sm:flex-row sm:items-center sm:gap-4"
          >
            <span className="w-44 shrink-0 text-sm font-semibold">
              {format.dateTime(new Date(l.starts_at), {
                weekday: 'short',
                day: 'numeric',
                month: 'numeric',
              })}{' '}
              {format.dateTime(new Date(l.starts_at), { timeStyle: 'short' })}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium">
                {l.subject?.name} – {l.title}
              </span>
              <span className="block text-sm text-text-secondary">
                {t(`lessonType.${l.type}`)} · {l.room} · {l.group?.name} ·{' '}
                {t('teacher.lessons.questions', {
                  approved: l.approvedCount,
                  total: l.questionCount,
                })}
              </span>
            </span>
            <LessonStatusChip status={l.status} />
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-3xl font-bold">{t('teacher.lessons.title')}</h1>
      {lessons.length === 0 && (
        <p className={`${card} text-text-secondary`}>{t('teacher.lessons.empty')}</p>
      )}
      {upcoming.length > 0 && (
        <section aria-labelledby="upcoming" className="mb-8">
          <h2 id="upcoming" className="mb-3 text-lg font-semibold">
            {t('teacher.lessons.upcoming')}
          </h2>
          {list(upcoming)}
        </section>
      )}
      {past.length > 0 && (
        <section aria-labelledby="past">
          <h2 id="past" className="mb-3 text-lg font-semibold">
            {t('teacher.lessons.past')}
          </h2>
          {list(past)}
        </section>
      )}
    </div>
  );
}

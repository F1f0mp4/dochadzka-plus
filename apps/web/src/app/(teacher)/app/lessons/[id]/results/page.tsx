import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { requireTeacher } from '@/lib/auth';
import { card } from '@/components/ui';
import { getLessonDetail } from '@/server/lessons';
import { finalizeResults, getLessonResults } from '@/server/quiz';
import { LessonHeader } from '../LessonHeader';
import { ResultsActions } from './ResultsActions';
import { ResultsTable } from './ResultsTable';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.results');
  return { title: t('title') };
}

/** T6 Výsledky — stat cards, per-student table with overrides, top 3, CSV, confirm. */
export default async function ResultsPage({ params }: PageProps<'/app/lessons/[id]/results'>) {
  const { id } = await params;
  const profile = await requireTeacher();
  const lesson = await getLessonDetail(id, profile.id).catch(() => null);
  if (!lesson) notFound();
  const t = await getTranslations('teacher.results');
  const format = await getFormatter();

  let data = await getLessonResults(id);
  // If the live page was closed before scoring ran, score now.
  if (data && !data.session.resultsReady && data.session.status === 'finished') {
    await finalizeResults(data.session.id);
    data = await getLessonResults(id);
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-6xl">
        <LessonHeader lesson={lesson} title={t('title')} />
        <p className={card}>{t('noSession')}</p>
      </div>
    );
  }

  const { stats, session } = data;
  return (
    <div className="mx-auto max-w-6xl">
      <LessonHeader lesson={lesson} title={t('title')}>
        <ResultsActions
          lessonId={id}
          sessionId={session.id}
          confirmed={session.status === 'confirmed'}
        />
      </LessonHeader>

      <section className="mb-6 grid gap-4 md:grid-cols-3" aria-label={t('title')}>
        <div className={card}>
          <p className="text-sm text-text-secondary">{t('presentToday')}</p>
          <p className="mt-1 font-heading text-4xl font-bold">
            {stats.present}
            <span className="text-2xl text-text-secondary"> / {stats.groupSize}</span>
          </p>
        </div>
        <div className={card}>
          <p className="text-sm text-text-secondary">{t('average')}</p>
          <p className="mt-1 font-heading text-4xl font-bold">
            {stats.averagePct === null ? '—' : `${stats.averagePct} %`}
          </p>
        </div>
        <div className={card}>
          <p className="text-sm text-text-secondary">{t('hardest')}</p>
          {stats.hardest ? (
            <>
              <p className="mt-1 line-clamp-2 font-semibold">
                Q{stats.hardest.position} · {stats.hardest.text}
              </p>
              <p className="text-sm text-danger">
                {t('hardestValue', { pct: stats.hardest.correctPct })}
              </p>
            </>
          ) : (
            <p className="mt-1 font-heading text-4xl font-bold">—</p>
          )}
        </div>
      </section>

      {session.endedAt && (
        <p className="mb-3 text-sm text-text-secondary">
          {t('subtitle', {
            lesson: lesson.title,
            time: format.dateTime(new Date(session.endedAt), { timeStyle: 'short' }),
          })}
        </p>
      )}
      <ResultsTable lessonId={id} rows={data.rows} locked={session.status === 'confirmed'} />
    </div>
  );
}

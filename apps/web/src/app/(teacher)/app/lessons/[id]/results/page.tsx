import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { requireTeacher } from '@/lib/auth';
import { card, eyebrow, stat } from '@/components/ui';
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

      <section
        className="mb-10 grid gap-px overflow-hidden rounded-card-lg border border-hairline-strong bg-hairline-strong md:grid-cols-3"
        aria-label={t('title')}
      >
        <div className="on-dark bg-ink p-6 text-paper">
          <p className={`${eyebrow} text-paper/60`}>{t('presentToday')}</p>
          <p className={`mt-4 ${stat}`}>
            <span className="text-lime">{stats.present}</span>
            <span className="text-3xl text-paper/50"> / {stats.groupSize}</span>
          </p>
        </div>
        <div className="bg-surface p-6">
          <p className={eyebrow}>{t('average')}</p>
          <p className={`mt-4 ${stat}`}>
            {stats.averagePct === null ? '—' : `${stats.averagePct} %`}
          </p>
        </div>
        <div className="bg-surface p-6">
          <p className={eyebrow}>{t('hardest')}</p>
          {stats.hardest ? (
            <>
              <p className="mt-4 line-clamp-2 font-display text-lg leading-snug font-semibold">
                <span className="font-mono text-sm text-ink-muted">Q{stats.hardest.position}</span>{' '}
                {stats.hardest.text}
              </p>
              <p className="mt-1 font-mono text-xs text-danger">
                {t('hardestValue', { pct: stats.hardest.correctPct })}
              </p>
            </>
          ) : (
            <p className={`mt-4 ${stat}`}>—</p>
          )}
        </div>
      </section>

      {session.endedAt && (
        <p className="mb-3 font-mono text-xs tracking-wide text-ink-muted">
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

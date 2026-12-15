import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { requireTeacher } from '@/lib/auth';
import { getLessonDetail } from '@/server/lessons';
import { listQuestions } from '@/server/questions';
import { btn, card } from '@/components/ui';
import { LessonHeader } from '../LessonHeader';
import { ReviewList } from './ReviewList';

export const maxDuration = 300;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.review');
  return { title: t('title') };
}

/** T4 Kontrola otázok — edit, regenerate, delete, add own, approve all. */
export default async function ReviewPage({ params }: PageProps<'/app/lessons/[id]/review'>) {
  const { id } = await params;
  const profile = await requireTeacher();
  const lesson = await getLessonDetail(id, profile.id).catch(() => null);
  if (!lesson) notFound();
  const [questions, t] = await Promise.all([listQuestions(id), getTranslations('teacher.review')]);
  const minutes = Math.max(
    1,
    Math.round((questions.length * lesson.settings.seconds_per_question) / 60),
  );

  return (
    <div className="mx-auto max-w-4xl">
      <LessonHeader lesson={lesson} title={t('title')} />
      <p className="-mt-6 mb-8 text-ink-muted">
        {lesson.title} · {t('summary', { count: questions.length, minutes })}
      </p>

      {lesson.locked && (
        <p
          role="status"
          className="mb-6 rounded-card border border-amber/40 bg-amber-soft px-4 py-3 text-sm text-on-amber-soft"
        >
          {(await getTranslations('teacher.prepare'))('locked')}
        </p>
      )}

      <ReviewList
        lessonId={lesson.id}
        locked={lesson.locked}
        canRegenerate={!!lesson.slides?.slides.some((s) => s.text.trim())}
        allowedTypes={lesson.settings.question_types}
        questions={questions}
      />

      {questions.length === 0 && <p className={`${card} mt-4 text-text-secondary`}>{t('empty')}</p>}

      <Link href={`/app/lessons/${lesson.id}/prepare`} className={`${btn.ghost} mt-6 -ml-3`}>
        {t('back')}
      </Link>
    </div>
  );
}

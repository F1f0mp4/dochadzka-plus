import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { requireTeacher } from '@/lib/auth';
import { getLessonDetail } from '@/server/lessons';
import { getTeacherState, latestSession } from '@/server/quiz';
import { LessonHeader } from '../LessonHeader';
import { LiveQuiz } from './LiveQuiz';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.live');
  return { title: t('title') };
}

/** T5 Živý kvíz — join code + QR, joined students, Štart / Pauza / Ukončiť, live answer counts. */
export default async function LivePage({ params }: PageProps<'/app/lessons/[id]/live'>) {
  const { id } = await params;
  const profile = await requireTeacher();
  const lesson = await getLessonDetail(id, profile.id).catch(() => null);
  if (!lesson) notFound();
  const session = await latestSession(id);
  if (!session) redirect(`/app/lessons/${id}/prepare`);
  if (session.status === 'confirmed') redirect(`/app/lessons/${id}/results`);
  const state = await getTeacherState(session.id);
  if (!state) notFound();
  const t = await getTranslations('teacher.live');

  return (
    <div className="mx-auto max-w-6xl">
      <LessonHeader lesson={lesson} title={t('title')} />
      <LiveQuiz lessonId={id} initial={state} />
    </div>
  );
}

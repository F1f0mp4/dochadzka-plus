import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { requireTeacher } from '@/lib/auth';
import { getTeacherState } from '@/server/quiz';
import { Projector } from './Projector';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.projector');
  return { title: t('title') };
}

/** P1–P3 — full-screen 16:9 view for the classroom projector, opened from T5. */
export default async function ProjectorPage({ params }: PageProps<'/projector/[sessionId]'>) {
  const { sessionId } = await params;
  await requireTeacher();
  const state = await getTeacherState(sessionId);
  if (!state) notFound();
  return <Projector initial={state} />;
}

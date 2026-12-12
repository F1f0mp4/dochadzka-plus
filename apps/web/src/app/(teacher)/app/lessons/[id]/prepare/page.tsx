import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Mic } from 'lucide-react';
import { requireTeacher } from '@/lib/auth';
import { getLessonDetail } from '@/server/lessons';
import { btn, card } from '@/components/ui';
import { LessonHeader } from '../LessonHeader';
import { GenerateButton } from './GenerateButton';
import { SettingsForm } from './SettingsForm';
import { SlidesCard } from './SlidesCard';

// Question generation runs inside this route's server action and can take a while.
export const maxDuration = 300;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.prepare');
  return { title: t('title') };
}

/** T3 Príprava hodiny — presentation upload, voice recording (Phase 5), quiz settings, "Vytvoriť otázky". */
export default async function PreparePage({ params }: PageProps<'/app/lessons/[id]/prepare'>) {
  const { id } = await params;
  const profile = await requireTeacher();
  const lesson = await getLessonDetail(id, profile.id).catch(() => null);
  if (!lesson) notFound();
  const t = await getTranslations('teacher.prepare');
  const hasText = !!lesson.slides?.slides.some((s) => s.text.trim());

  return (
    <div className="mx-auto max-w-6xl">
      <LessonHeader lesson={lesson} title={lesson.title}>
        {lesson.questionCount > 0 && (
          <Link href={`/app/lessons/${lesson.id}/review`} className={btn.secondary}>
            {t('review', { count: lesson.questionCount })}
          </Link>
        )}
        <GenerateButton
          lessonId={lesson.id}
          disabled={lesson.locked || !hasText}
          again={lesson.questionCount > 0}
          disabledReason={lesson.locked ? t('locked') : !hasText ? t('needSlides') : undefined}
        />
      </LessonHeader>

      {lesson.locked && (
        <p
          role="status"
          className="mb-6 rounded-button bg-amber-soft px-4 py-3 text-sm text-on-amber-soft"
        >
          {t('locked')}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <SlidesCard
          lessonId={lesson.id}
          locked={lesson.locked}
          status={lesson.slidesStatus}
          slides={
            lesson.slides
              ? {
                  fileName: lesson.slides.fileName,
                  sizeBytes: lesson.slides.sizeBytes,
                  format: lesson.slides.format,
                  slides: lesson.slides.slides.map((s) => ({
                    ref: s.ref,
                    text: s.text.slice(0, 160),
                  })),
                }
              : null
          }
        />

        <section aria-labelledby="recording-title" className={card}>
          <h2 id="recording-title" className="text-lg font-semibold">
            {t('recording.title')}
          </h2>
          <div className="mt-4 flex items-start gap-3 rounded-card bg-bg p-4 text-sm text-text-secondary">
            <Mic size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
            <p>{t('recording.soon')}</p>
          </div>
        </section>

        <SettingsForm lessonId={lesson.id} locked={lesson.locked} settings={lesson.settings} />
      </div>
    </div>
  );
}

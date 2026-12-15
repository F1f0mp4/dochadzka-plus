import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { requireTeacher } from '@/lib/auth';
import { getLessonDetail } from '@/server/lessons';
import { btn } from '@/components/ui';
import { hasMaterial } from '@/server/questions';
import { LessonHeader } from '../LessonHeader';
import { GenerateButton } from './GenerateButton';
import { RecordingCard } from './RecordingCard';
import { SettingsForm } from './SettingsForm';
import { SlidesCard } from './SlidesCard';

// Question generation runs inside this route's server action and can take a while.
export const maxDuration = 300;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.prepare');
  return { title: t('title') };
}

/** T3 Príprava hodiny — presentation upload, voice recording, quiz settings, "Vytvoriť otázky". */
export default async function PreparePage({ params }: PageProps<'/app/lessons/[id]/prepare'>) {
  const { id } = await params;
  const profile = await requireTeacher();
  const lesson = await getLessonDetail(id, profile.id).catch(() => null);
  if (!lesson) notFound();
  const t = await getTranslations('teacher.prepare');
  const hasText = hasMaterial(lesson);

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
          className="mb-6 rounded-card border border-amber/40 bg-amber-soft px-4 py-3 text-sm text-on-amber-soft"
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

        <RecordingCard
          lessonId={lesson.id}
          locked={lesson.locked}
          parts={lesson.recording.parts}
          totalSec={lesson.recording.totalSec}
        />

        <SettingsForm lessonId={lesson.id} locked={lesson.locked} settings={lesson.settings} />
      </div>
    </div>
  );
}

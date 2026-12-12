'use client';
import { Check, Download, Trophy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { btn } from '@/components/ui';
import { controlAction } from '../quiz-actions';

export function ResultsActions({
  lessonId,
  sessionId,
  confirmed,
}: {
  lessonId: string;
  sessionId: string;
  confirmed: boolean;
}) {
  const t = useTranslations('teacher.results');
  const router = useRouter();
  const [pending, start] = useTransition();
  const [podium, setPodium] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={btn.secondary}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await controlAction(sessionId, 'podium');
            if (r.ok) {
              setPodium(true);
              window.open(`/projector/${sessionId}`, 'dochadzka-projector');
            }
          })
        }
      >
        <Trophy size={18} aria-hidden="true" />
        {podium ? t('top3Shown') : t('showTop3')}
      </button>
      <a href={`/app/lessons/${lessonId}/results/export`} className={btn.secondary} download>
        <Download size={18} aria-hidden="true" />
        {t('exportCsv')}
      </a>
      <button
        type="button"
        className={btn.primary}
        disabled={pending || confirmed}
        onClick={() =>
          start(async () => {
            await controlAction(sessionId, 'confirm');
            router.refresh();
          })
        }
      >
        <Check size={18} aria-hidden="true" />
        {confirmed ? t('confirmed') : t('confirm')}
      </button>
    </div>
  );
}

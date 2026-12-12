'use client';
import { Loader2, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { btn } from '@/components/ui';
import { generateAction } from '../actions';
import { useGenerationMessage } from '../useGenerationMessage';

export function GenerateButton({
  lessonId,
  disabled,
  again,
  disabledReason,
}: {
  lessonId: string;
  disabled: boolean;
  again: boolean;
  disabledReason?: string;
}) {
  const t = useTranslations('teacher.prepare');
  const message = useGenerationMessage();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onClick = () =>
    start(async () => {
      setError(null);
      const result = await generateAction(lessonId);
      if (!result.ok) return setError(message(result));
      router.push(`/app/lessons/${lessonId}/review`);
    });

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        className={btn.primary}
        onClick={onClick}
        disabled={disabled || pending}
        aria-describedby={disabledReason ? 'generate-reason' : undefined}
      >
        {pending ? (
          <Loader2
            size={18}
            aria-hidden="true"
            className="animate-spin motion-reduce:animate-none"
          />
        ) : (
          <Sparkles size={18} aria-hidden="true" />
        )}
        {pending ? t('generating') : again ? t('generateAgain') : t('generate')}
      </button>
      {again && !pending && !disabled && (
        <p className="max-w-xs text-right text-xs text-text-secondary">{t('generateHint')}</p>
      )}
      {disabledReason && (
        <p id="generate-reason" className="text-xs text-text-secondary">
          {disabledReason}
        </p>
      )}
      {error && (
        <p role="alert" className="max-w-xs text-right text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

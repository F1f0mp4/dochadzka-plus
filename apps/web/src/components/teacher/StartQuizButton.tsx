'use client';
import { Play } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { btn } from '@/components/ui';
import { startQuizAction } from '@/app/(teacher)/app/lessons/[id]/quiz-actions';

export function StartQuizButton({
  lessonId,
  label,
  approveFirst = false,
  disabled = false,
}: {
  lessonId: string;
  label: string;
  approveFirst?: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations('teacher.live.startError');
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        className={btn.primary}
        disabled={disabled || pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await startQuizAction(lessonId, approveFirst);
            if (result && !result.ok) setError(t(result.error));
          })
        }
      >
        <Play size={18} aria-hidden="true" />
        {label}
      </button>
      {error && (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </span>
  );
}

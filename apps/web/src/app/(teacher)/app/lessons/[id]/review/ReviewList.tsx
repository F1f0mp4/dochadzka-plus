'use client';
import { CheckCircle2, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import type { QuestionType } from '@dochadzka/shared';
import type { ReviewQuestion } from '@/server/questions';
import { btn } from '@/components/ui';
import { StartQuizButton } from '@/components/teacher/StartQuizButton';
import { approveAction } from '../actions';
import { QuestionCard } from './QuestionCard';
import { QuestionForm } from './QuestionForm';

export function ReviewList({
  lessonId,
  locked,
  canRegenerate,
  allowedTypes,
  questions,
}: {
  lessonId: string;
  locked: boolean;
  canRegenerate: boolean;
  allowedTypes: QuestionType[];
  questions: ReviewQuestion[];
}) {
  const t = useTranslations('teacher.review');
  const [adding, setAdding] = useState(false);
  const [pending, start] = useTransition();
  const approved = questions.filter((q) => q.approved).length;
  const allApproved = questions.length > 0 && approved === questions.length;

  const approveAll = () =>
    start(async () => {
      await approveAction(lessonId, 'all');
    });

  return (
    <>
      <div className="sticky top-0 z-10 -mx-2 mb-6 flex flex-wrap items-center gap-2 border-b border-hairline bg-paper/85 px-2 py-3 backdrop-blur-md">
        <button
          type="button"
          className={btn.secondary}
          onClick={() => setAdding(true)}
          disabled={locked || adding}
        >
          <Plus size={18} aria-hidden="true" />
          {t('addOwn')}
        </button>
        <span
          className="mr-auto font-mono text-xs tracking-wider text-ink-muted uppercase tabular-nums"
          aria-live="polite"
        >
          {t('approvedCount', { approved, total: questions.length })}
        </span>
        <button
          type="button"
          className={btn.secondary}
          onClick={approveAll}
          disabled={locked || pending || allApproved}
        >
          <CheckCircle2 size={18} aria-hidden="true" />
          {t('approveAll')}
        </button>
        <StartQuizButton
          lessonId={lessonId}
          label={t('approveAndStart')}
          approveFirst
          disabled={locked || pending || questions.length === 0}
        />
      </div>

      {adding && (
        <div className="mb-4">
          <QuestionForm
            lessonId={lessonId}
            questionId={null}
            allowedTypes={allowedTypes}
            onDone={() => setAdding(false)}
          />
        </div>
      )}

      <ol className="space-y-4">
        {questions.map((q, i) => (
          <li key={q.id}>
            <QuestionCard
              lessonId={lessonId}
              index={i}
              question={q}
              locked={locked}
              canRegenerate={canRegenerate && q.source !== 'manual'}
              allowedTypes={allowedTypes}
            />
          </li>
        ))}
      </ol>
    </>
  );
}

'use client';
import { CheckCircle2, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import type { QuestionType } from '@dochadzka/shared';
import type { ReviewQuestion } from '@/server/questions';
import { btn } from '@/components/ui';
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
  const [notice, setNotice] = useState<string | null>(null);
  const approved = questions.filter((q) => q.approved).length;
  const allApproved = questions.length > 0 && approved === questions.length;

  const approveAll = (andStart: boolean) =>
    start(async () => {
      setNotice(null);
      const result = await approveAction(lessonId, 'all');
      // Starting the live quiz (T5) is Phase 3; for now confirm the approval.
      if (result.ok && andStart) setNotice(t('startNextPhase'));
    });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={btn.secondary}
          onClick={() => setAdding(true)}
          disabled={locked || adding}
        >
          <Plus size={18} aria-hidden="true" />
          {t('addOwn')}
        </button>
        <span className="mr-auto text-sm text-text-secondary" aria-live="polite">
          {t('approvedCount', { approved, total: questions.length })}
        </span>
        <button
          type="button"
          className={btn.secondary}
          onClick={() => approveAll(false)}
          disabled={locked || pending || allApproved}
        >
          <CheckCircle2 size={18} aria-hidden="true" />
          {t('approveAll')}
        </button>
        <button
          type="button"
          className={btn.primary}
          onClick={() => approveAll(true)}
          disabled={locked || pending || questions.length === 0}
        >
          {t('approveAndStart')}
        </button>
      </div>

      {notice && (
        <p
          role="status"
          className="mb-4 rounded-button bg-primary-soft px-4 py-3 text-sm text-primary"
        >
          {notice}
        </p>
      )}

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

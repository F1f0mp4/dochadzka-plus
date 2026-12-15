'use client';
import {
  Check,
  Loader2,
  Mic,
  Pencil,
  Presentation,
  RefreshCw,
  Trash2,
  UserPen,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import type { QuestionType } from '@dochadzka/shared';
import type { ReviewQuestion } from '@/server/questions';
import { btn, card, chip } from '@/components/ui';
import { approveAction, deleteQuestionAction, regenerateAction } from '../actions';
import { useGenerationMessage } from '../useGenerationMessage';
import { QuestionForm } from './QuestionForm';

const LETTERS = ['A', 'B', 'C', 'D'];
const TILE = [
  'bg-answer-a text-ink',
  'bg-answer-b text-white',
  'bg-answer-c text-white',
  'bg-answer-d text-white',
];
const DIFFICULTY_CHIP = { easy: chip.success, medium: chip.warning, hard: chip.danger } as const;

export function QuestionCard({
  lessonId,
  index,
  question: q,
  locked,
  canRegenerate,
  allowedTypes,
}: {
  lessonId: string;
  index: number;
  question: ReviewQuestion;
  locked: boolean;
  canRegenerate: boolean;
  allowedTypes: QuestionType[];
}) {
  const t = useTranslations('teacher.review');
  const message = useGenerationMessage();
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (editing) {
    return (
      <QuestionForm
        lessonId={lessonId}
        questionId={q.id}
        initial={q}
        allowedTypes={allowedTypes}
        onDone={() => setEditing(false)}
      />
    );
  }

  const run = (fn: () => Promise<string | null>) =>
    start(async () => {
      setError(null);
      setError(await fn());
    });

  const SourceIcon = q.source === 'slide' ? Presentation : q.source === 'recording' ? Mic : UserPen;
  const options = q.type === 'true_false' ? [t('form.trueLabel'), t('form.falseLabel')] : q.options;
  const tf = q.type === 'true_false';

  return (
    <article
      aria-labelledby={`q-${q.id}`}
      aria-busy={pending}
      className={`${card} ${q.approved ? 'border-success/50' : ''} ${pending ? 'opacity-60' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 font-mono text-[11px] font-medium tracking-wider text-ink-muted uppercase">
          {t('number', { n: index + 1 })}
        </span>
        <span className={chip.primary}>
          <SourceIcon size={14} aria-hidden="true" className="mr-1" />
          {q.source === 'manual'
            ? t('source.manual')
            : t(`source.${q.source}`, { ref: q.source_ref ?? '' })}
        </span>
        <span className={DIFFICULTY_CHIP[q.difficulty]}>{t(`difficulty.${q.difficulty}`)}</span>
        {q.type === 'true_false' && <span className={chip.neutral}>{t('type.true_false')}</span>}
        {q.approved && (
          <span className={chip.success}>
            <Check size={14} aria-hidden="true" className="mr-1" />
            {t('approved')}
          </span>
        )}
        <div className="ml-auto flex gap-1">
          <button
            type="button"
            className={btn.ghost}
            disabled={locked || pending}
            onClick={() => setEditing(true)}
          >
            <Pencil size={16} aria-hidden="true" />
            {t('edit')}
          </button>
          {canRegenerate && (
            <button
              type="button"
              className={btn.ghost}
              disabled={locked || pending}
              onClick={() =>
                run(async () => {
                  const r = await regenerateAction(lessonId, q.id);
                  return r.ok ? null : message(r);
                })
              }
            >
              {pending ? (
                <Loader2
                  size={16}
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              ) : (
                <RefreshCw size={16} aria-hidden="true" />
              )}
              {t('regenerate')}
            </button>
          )}
          <button
            type="button"
            className={btn.ghost}
            aria-label={t('delete')}
            title={t('delete')}
            disabled={locked || pending}
            onClick={() => {
              if (!window.confirm(t('deleteConfirm'))) return;
              run(async () =>
                (await deleteQuestionAction(lessonId, q.id)).ok ? null : t('deleteConfirm'),
              );
            }}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <h2
        id={`q-${q.id}`}
        className="mt-4 font-display text-xl leading-snug font-semibold tracking-[-0.02em]"
      >
        {q.text}
      </h2>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {options.map((_, i) => {
          const correct = i === q.correct_index;
          return (
            <li
              key={i}
              className={`flex min-h-12 items-center gap-3 rounded-xl border px-2.5 py-2 text-sm ${
                correct
                  ? 'border-success bg-success-soft font-medium text-success'
                  : 'border-hairline-strong'
              }`}
            >
              {!tf && (
                <span
                  aria-hidden
                  className={`flex size-7 shrink-0 items-center justify-center rounded-lg font-display text-sm font-bold ${TILE[i]}`}
                >
                  {LETTERS[i]}
                </span>
              )}
              <span className="flex-1">
                {!tf && <span className="sr-only">{LETTERS[i]} · </span>}
                {options[i]}
              </span>
              {correct && (
                <>
                  <Check size={16} aria-hidden="true" />
                  <span className="sr-only">({t('correct')})</span>
                </>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex items-center justify-between gap-2">
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : (
          <span />
        )}
        {!q.approved && (
          <button
            type="button"
            className={btn.secondary}
            disabled={locked || pending}
            onClick={() =>
              run(async () => ((await approveAction(lessonId, [q.id])).ok ? null : null))
            }
          >
            <Check size={16} aria-hidden="true" />
            {t('approve')}
          </button>
        )}
      </div>
    </article>
  );
}

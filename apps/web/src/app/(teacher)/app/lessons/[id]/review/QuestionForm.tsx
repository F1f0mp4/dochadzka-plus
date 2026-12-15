'use client';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import type { Difficulty, QuestionType } from '@dochadzka/shared';
import { questionDraftSchema } from '@dochadzka/shared/schemas';
import type { ReviewQuestion } from '@/server/questions';
import { btn, card, input } from '@/components/ui';
import { saveQuestionAction } from '../actions';

const LETTERS = ['A', 'B', 'C', 'D'];

/** Edit an existing question or write a new one ("+ Pridať vlastnú otázku"). Saving approves it. */
export function QuestionForm({
  lessonId,
  questionId,
  initial,
  allowedTypes,
  onDone,
}: {
  lessonId: string;
  questionId: string | null;
  initial?: ReviewQuestion;
  allowedTypes: QuestionType[];
  onDone: () => void;
}) {
  const t = useTranslations('teacher.review');
  const [type, setType] = useState<QuestionType>(initial?.type ?? allowedTypes[0] ?? 'single');
  const [text, setText] = useState(initial?.text ?? '');
  const [options, setOptions] = useState<string[]>(
    initial?.type === 'single' ? initial.options : ['', '', '', ''],
  );
  const [correct, setCorrect] = useState(initial?.correct_index ?? 0);
  const [difficulty, setDifficulty] = useState<Difficulty>(initial?.difficulty ?? 'medium');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const tfOptions = [t('form.trueLabel'), t('form.falseLabel')];
  const shown = type === 'true_false' ? tfOptions : options;
  const types: QuestionType[] =
    initial && !allowedTypes.includes(initial.type)
      ? [...allowedTypes, initial.type]
      : allowedTypes;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const draft = {
      type,
      text,
      options: type === 'true_false' ? ['Pravda', 'Nepravda'] : options,
      correct_index: type === 'true_false' ? Math.min(correct, 1) : correct,
      difficulty,
    };
    if (!questionDraftSchema.safeParse(draft).success) return setError(t('form.invalid'));
    start(async () => {
      const result = await saveQuestionAction(lessonId, questionId, draft);
      if (!result.ok) return setError(t('form.invalid'));
      onDone();
    });
  };

  const fieldId = (s: string) => `${questionId ?? 'new'}-${s}`;

  return (
    <form
      onSubmit={submit}
      className={`${card} space-y-4 border-ink shadow-[0_24px_48px_-28px_rgb(17_18_22/0.45)]`}
      aria-label={t(questionId ? 'edit' : 'addOwn')}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          {t('form.type')}
          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value as QuestionType);
              setCorrect(0);
            }}
            className={`${input} mt-1`}
          >
            {types.map((ty) => (
              <option key={ty} value={ty}>
                {t(`type.${ty}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          {t('form.difficulty')}
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as Difficulty)}
            className={`${input} mt-1`}
          >
            {(['easy', 'medium', 'hard'] as const).map((d) => (
              <option key={d} value={d}>
                {t(`difficulty.${d}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block text-sm font-medium" htmlFor={fieldId('text')}>
        {t('form.question')}
      </label>
      <textarea
        id={fieldId('text')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        required
        minLength={5}
        maxLength={500}
        rows={2}
        className={`${input} -mt-3 py-2`}
      />

      <fieldset>
        <legend className="text-sm font-medium">{t('form.correct')}</legend>
        <div className="mt-2 space-y-2">
          {shown.map((value, i) => (
            <div key={i} className="flex items-center gap-3">
              <input
                type="radio"
                name={fieldId('correct')}
                checked={correct === i}
                onChange={() => setCorrect(i)}
                aria-label={`${t('form.correct')}: ${type === 'true_false' ? value : LETTERS[i]}`}
                className="size-5 accent-success"
              />
              {type === 'true_false' ? (
                <span className="text-sm">{value}</span>
              ) : (
                <input
                  value={value}
                  onChange={(e) =>
                    setOptions(options.map((o, j) => (j === i ? e.target.value : o)))
                  }
                  required
                  maxLength={200}
                  aria-label={t('form.option', { letter: LETTERS[i] ?? '' })}
                  placeholder={t('form.option', { letter: LETTERS[i] ?? '' })}
                  className={input}
                />
              )}
            </div>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className={btn.secondary} onClick={onDone} disabled={pending}>
          {t('form.cancel')}
        </button>
        <button type="submit" className={btn.primary} disabled={pending}>
          {t('form.save')}
        </button>
      </div>
    </form>
  );
}

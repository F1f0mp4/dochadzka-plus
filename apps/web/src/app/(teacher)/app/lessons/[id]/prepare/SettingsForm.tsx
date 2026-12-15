'use client';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import type { LessonQuizSettings } from '@dochadzka/shared/schemas';
import { btn, card, input } from '@/components/ui';
import { saveSettingsAction } from '../actions';

export function SettingsForm({
  lessonId,
  locked,
  settings,
}: {
  lessonId: string;
  locked: boolean;
  settings: LessonQuizSettings;
}) {
  const t = useTranslations('teacher.prepare.settings');
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const onSubmit = (form: FormData) =>
    start(async () => {
      const types = form.getAll('question_types').map(String);
      const result = await saveSettingsAction(lessonId, {
        question_count: Number(form.get('question_count')),
        seconds_per_question: Number(form.get('seconds_per_question')),
        pass_threshold: Number(form.get('pass_threshold')) / 100,
        reminder_minutes: Number(form.get('reminder_minutes')),
        question_types: types,
      });
      setNotice(result.ok ? { ok: true, text: t('saved') } : { ok: false, text: t('invalid') });
    });

  const number = (
    name: keyof LessonQuizSettings,
    label: string,
    value: number,
    min: number,
    max: number,
  ) => (
    <label className="flex flex-col justify-between gap-1 text-sm font-medium">
      {label}
      <input
        name={name}
        type="number"
        inputMode="numeric"
        required
        min={min}
        max={max}
        defaultValue={value}
        disabled={locked}
        className={input}
      />
    </label>
  );

  return (
    <section aria-labelledby="settings-title" className={card}>
      <h2 id="settings-title" className="font-display text-xl font-semibold">
        {t('title')}
      </h2>
      <form action={onSubmit} className="mt-4 space-y-4" onChange={() => setNotice(null)}>
        <div className="grid grid-cols-2 gap-3">
          {number('question_count', t('questionCount'), settings.question_count, 1, 30)}
          {number(
            'seconds_per_question',
            t('secondsPerQuestion'),
            settings.seconds_per_question,
            5,
            300,
          )}
          {number(
            'pass_threshold',
            t('passThreshold'),
            Math.round(settings.pass_threshold * 100),
            0,
            100,
          )}
          {number('reminder_minutes', t('reminder'), settings.reminder_minutes, 0, 60)}
        </div>
        <fieldset>
          <legend className="text-sm font-medium">{t('types')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(['single', 'true_false'] as const).map((type) => (
              <label
                key={type}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-input-border px-4 text-sm has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary"
              >
                <input
                  type="checkbox"
                  name="question_types"
                  value={type}
                  defaultChecked={settings.question_types.includes(type)}
                  disabled={locked}
                  className="accent-primary"
                />
                {type === 'single' ? t('single') : t('trueFalse')}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center gap-3">
          <button type="submit" className={btn.secondary} disabled={locked || pending}>
            {t('save')}
          </button>
          {notice && (
            <p role="status" className={`text-sm ${notice.ok ? 'text-success' : 'text-danger'}`}>
              {notice.text}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}

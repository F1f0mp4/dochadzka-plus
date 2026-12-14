'use client';
import { CircleCheck, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { startTransition, useActionState, type FormEvent } from 'react';
import { btn, input } from '@/components/ui';
import type { PilotField } from '@/server/pilot';
import { pilotRequestAction, type PilotFormState } from './actions';
import { HONEYPOT } from './pilot-form';

const INVALID = {
  name: 'invalidName',
  faculty: 'invalidFaculty',
  email: 'invalidEmail',
  message: 'invalidMessage',
} as const satisfies Record<PilotField, string>;

export function PilotForm() {
  const t = useTranslations('landing.contact');
  const [state, action, pending] = useActionState<PilotFormState, FormData>(
    pilotRequestAction,
    null,
  );

  if (state?.ok) {
    return (
      <p
        role="status"
        className="flex items-start gap-3 rounded-card bg-success-soft p-5 font-medium text-success"
      >
        <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
        {t('success')}
      </p>
    );
  }

  const invalid = new Set(state && state.error === 'invalid' ? state.fields : []);

  // Submit without React's automatic form reset, so typed values survive a validation error.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  }

  const field = (name: PilotField) => ({
    id: `pilot-${name}`,
    name,
    'aria-invalid': invalid.has(name) || undefined,
    'aria-describedby': invalid.has(name) ? `pilot-${name}-error` : undefined,
  });

  const error = (name: PilotField) =>
    invalid.has(name) && (
      <p id={`pilot-${name}-error`} className="mt-1 text-sm font-medium text-danger">
        {t(INVALID[name])}
      </p>
    );

  const label = 'mb-1.5 block text-sm font-semibold';

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pilot-name" className={label}>
            {t('name')}
          </label>
          <input
            {...field('name')}
            className={input}
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
          />
          {error('name')}
        </div>
        <div>
          <label htmlFor="pilot-email" className={label}>
            {t('email')}
          </label>
          <input
            {...field('email')}
            type="email"
            className={input}
            required
            maxLength={200}
            autoComplete="email"
          />
          {error('email')}
        </div>
      </div>
      <div>
        <label htmlFor="pilot-faculty" className={label}>
          {t('faculty')}
        </label>
        <input
          {...field('faculty')}
          className={input}
          required
          minLength={2}
          maxLength={200}
          autoComplete="organization"
        />
        {error('faculty')}
      </div>
      <div>
        <label htmlFor="pilot-message" className={label}>
          {t('message')} <span className="font-normal text-text-secondary">{t('optional')}</span>
        </label>
        <textarea
          {...field('message')}
          rows={4}
          maxLength={2000}
          placeholder={t('messagePlaceholder')}
          className={`${input} py-2`}
        />
        {error('message')}
      </div>

      {/* Honeypot: hidden from people and assistive tech, left empty by them. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={`pilot-${HONEYPOT}`}>{t('honeypot')}</label>
        <input id={`pilot-${HONEYPOT}`} name={HONEYPOT} tabIndex={-1} autoComplete="off" />
      </div>

      {state && state.error === 'failed' && (
        <p
          role="alert"
          className="rounded-button bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
        >
          {t('error')}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-text-secondary">{t('privacy')}</p>
        <button type="submit" disabled={pending} className={`${btn.primary} shrink-0 px-6`}>
          <Send aria-hidden className="size-4" />
          {pending ? t('sending') : t('submit')}
        </button>
      </div>
    </form>
  );
}

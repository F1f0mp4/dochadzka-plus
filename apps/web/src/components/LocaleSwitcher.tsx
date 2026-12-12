'use client';
import { LOCALES, type Locale } from '@dochadzka/shared/i18n';
import { useLocale, useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { setLocale } from '@/i18n/actions';

export function LocaleSwitcher() {
  const t = useTranslations('common');
  const current = useLocale();
  const [pending, startTransition] = useTransition();

  return (
    <div
      role="group"
      aria-label={t('language')}
      className="inline-flex rounded-full border border-border bg-surface p-1"
    >
      {LOCALES.map((l: Locale) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={current === l}
          disabled={pending}
          onClick={() => startTransition(() => setLocale(l))}
          className={`min-h-9 rounded-full px-3 text-xs font-semibold uppercase ${
            current === l ? 'bg-primary text-on-primary' : 'text-text-secondary hover:text-text'
          }`}
        >
          <span className="sr-only">{t(`languages.${l}`)}</span>
          <span aria-hidden="true">{l}</span>
        </button>
      ))}
    </div>
  );
}

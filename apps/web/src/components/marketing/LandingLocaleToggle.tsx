'use client';
import { LOCALES, type Locale } from '@dochadzka/shared/i18n';
import { useLocale, useTranslations } from 'next-intl';
import { useOptimistic, useTransition } from 'react';
import { setLocale } from '@/i18n/actions';

/** SK | EN segmented control with a pill that slides to the active language. */
export function LandingLocaleToggle() {
  const t = useTranslations('common');
  const current = useLocale() as Locale;
  const [optimistic, setOptimistic] = useOptimistic(current);
  const [pending, startTransition] = useTransition();
  const index = Math.max(0, LOCALES.indexOf(optimistic));

  return (
    <div
      role="group"
      aria-label={t('language')}
      aria-busy={pending || undefined}
      className="relative inline-grid h-11 grid-flow-col auto-cols-fr rounded-full border border-hairline-strong p-0.5"
    >
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 rounded-full bg-ink transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          width: `calc((100% - 4px) / ${LOCALES.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {LOCALES.map((l: Locale) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={optimistic === l}
          onClick={() => {
            if (l === optimistic) return;
            startTransition(async () => {
              setOptimistic(l);
              await setLocale(l);
            });
          }}
          className={`relative z-10 min-w-11 rounded-full px-3 font-mono text-[11px] font-medium uppercase tracking-wider transition-colors duration-300 ${
            optimistic === l ? 'text-paper' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <span className="sr-only">{t(`languages.${l}`)}</span>
          <span aria-hidden="true">{l}</span>
        </button>
      ))}
    </div>
  );
}

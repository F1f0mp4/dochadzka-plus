import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Wordmark } from '@/components/brand';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';

/** Split screen for sign-in and the waitlist: an ink brand panel beside the form, as on the landing. */
export async function AuthShell({ children }: { children: ReactNode }) {
  const t = await getTranslations();
  const brand = t('brand.name');
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section
        aria-hidden
        className="on-dark l-grid-dark relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-paper lg:flex xl:p-14"
      >
        <Link href="/" tabIndex={-1} className="self-start">
          <Wordmark brand={brand} className="text-2xl" />
        </Link>
        <div>
          <p className="flex items-center gap-3 font-mono text-[11px] tracking-wider text-paper/55 uppercase">
            <span className="size-2 rounded-full bg-lime ring-4 ring-lime/25" />
            {t('landing.hero.eyebrow')}
          </p>
          <p className="mt-6 max-w-[14ch] font-display text-[clamp(2.75rem,4.6vw,4.4rem)] leading-[0.95] font-semibold tracking-[-0.05em]">
            {t.rich('landing.hero.title', {
              mark: (chunks) => <span className="text-lime">{chunks}</span>,
            })}
          </p>
          <p className="mt-6 max-w-[38ch] text-lg leading-relaxed text-paper/65">
            {t('landing.hero.subtitle')}
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 font-mono text-[11px] tracking-wider text-paper/55 uppercase">
          {(['specQuestions', 'specTime', 'specThreshold'] as const).map((k) => (
            <li key={k}>{t(`landing.hero.${k}`)}</li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label={brand} className="flex min-h-11 items-center lg:invisible">
            <Wordmark brand={brand} />
          </Link>
          <LocaleSwitcher />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </div>
    </main>
  );
}

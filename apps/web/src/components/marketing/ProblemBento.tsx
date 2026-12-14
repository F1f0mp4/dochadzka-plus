import { ArrowRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Reveal } from './Reveal';

/* Hand-drawn-looking signature strokes for the sheet. Decorative only. */
const SIGNATURES = [
  'M2 20 C8 4 16 4 18 16 S26 28 32 12 S44 2 48 14 S58 24 66 10 S80 8 92 16',
  'M2 16 C10 22 14 6 22 10 S30 24 40 14 S50 4 58 18 S72 20 80 8',
  'M2 18 C6 8 14 6 16 14 S20 24 28 18 S36 6 44 10 S56 22 70 14',
  '',
  'M2 14 C12 2 20 26 30 14 S44 6 50 18 S62 10 74 16 S86 12 96 10',
  'M2 20 C8 10 12 4 20 12 S28 22 34 14 S46 6 54 16',
];

/* The same stroke twice: the point of "signing for a friend". */
const PROXY_SIG = 'M2 22 C10 4 18 2 22 16 S30 30 38 14 S50 2 56 16 S66 28 76 12 S92 6 108 18';

function Signature({ d, className }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 110 30" className={className} fill="none" aria-hidden>
      <path
        d={d}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const card =
  'group relative h-full overflow-hidden rounded-[22px] border transition-[transform,box-shadow,border-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1';

export async function ProblemBento() {
  const t = await getTranslations('landing.problem');

  return (
    <ul className="grid gap-4 md:grid-cols-6">
      {/* 01 · Paper lists — wide, light, with the sheet → system diagram */}
      <Reveal as="li" className="md:col-span-4">
        <article
          className={`${card} grid gap-8 border-hairline-strong bg-surface p-6 hover:shadow-[0_30px_60px_-36px_rgb(17_18_22/0.4)] sm:grid-cols-[1fr_1.15fr] sm:p-8`}
        >
          <div className="flex flex-col">
            <span className="font-mono text-xs text-ink-muted">01</span>
            <h3 className="mt-auto pt-10 font-display text-2xl font-semibold sm:text-[1.75rem]">
              {t('paper.title')}
            </h3>
            <p className="mt-3 max-w-sm text-ink-muted">{t('paper.body')}</p>
          </div>

          <div aria-hidden className="relative flex items-center gap-3">
            {/* The sheet */}
            <div className="w-[62%] shrink-0 -rotate-[3deg] rounded-md border border-hairline-strong bg-[#fffef8] p-3 shadow-[0_12px_24px_-16px_rgb(17_18_22/0.45)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-0">
              <p className="border-b border-ink/30 pb-1.5 font-mono text-[10px] uppercase tracking-wider">
                {t('paper.sheet')}
              </p>
              <ol className="mt-1">
                {SIGNATURES.map((d, i) => (
                  <li
                    key={i}
                    className="flex h-7 items-center gap-2 border-b border-dashed border-ink/15 last:border-0"
                  >
                    <span className="w-4 font-mono text-[9px] text-ink-muted tabular-nums">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    {d ? (
                      <Signature d={d} className="h-5 w-full text-[#1d3a8a]" />
                    ) : (
                      <span className="h-px flex-1" />
                    )}
                  </li>
                ))}
              </ol>
            </div>
            {/* → the system */}
            <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
              <ArrowRight className="size-5 text-ink-muted transition-transform duration-500 group-hover:translate-x-1" />
              <span className="text-center font-mono text-[10px] uppercase leading-tight tracking-wider text-ink-muted">
                {t('paper.retype')}
              </span>
              <div className="mt-1 grid w-full gap-1">
                {[0, 1, 2, 3].map((r) => (
                  <div key={r} className="flex gap-1">
                    <span className="h-3 w-1/3 rounded-sm bg-paper-deep" />
                    <span
                      className={`h-3 flex-1 rounded-sm ${r === 2 ? 'border border-dashed border-ink/40' : 'bg-paper-deep'}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </article>
      </Reveal>

      {/* 02 · Signing for a friend — narrow, dark, two identical signatures */}
      <Reveal as="li" delay={90} className="md:col-span-2">
        <article
          className={`${card} flex flex-col border-ink bg-ink p-6 text-paper hover:shadow-[0_30px_60px_-30px_rgb(17_18_22/0.7)] sm:p-8`}
        >
          <span className="font-mono text-xs text-paper/50">02</span>
          <div aria-hidden className="mt-6 grid gap-2">
            {['07', '19'].map((n) => (
              <div
                key={n}
                className="flex items-center gap-3 rounded-lg border border-paper/10 px-3 py-2 transition-colors duration-500 group-hover:border-lime/60 group-hover:bg-lime/[0.07]"
              >
                <span className="font-mono text-[10px] text-paper/50">{n}</span>
                <Signature d={PROXY_SIG} className="h-6 w-full text-paper" />
              </div>
            ))}
            <p className="mt-1 self-end font-mono text-[11px] uppercase tracking-wider">
              <span className="rounded bg-lime px-1.5 py-0.5 text-ink">{t('proxy.sameHand')}</span>
            </p>
          </div>
          <h3 className="mt-auto pt-8 font-display text-2xl font-semibold">{t('proxy.title')}</h3>
          <p className="mt-3 text-paper/70">{t('proxy.body')}</p>
        </article>
      </Reveal>

      {/* 03 · No feedback — full width, a chart with nothing in it */}
      <Reveal as="li" delay={60} className="md:col-span-6">
        <article
          className={`${card} grid items-end gap-8 border-hairline-strong bg-paper-deep p-6 sm:p-8 md:grid-cols-[1fr_1.4fr]`}
        >
          <div>
            <span className="font-mono text-xs text-ink-muted">03</span>
            <h3 className="mt-10 font-display text-2xl font-semibold sm:text-[1.75rem]">
              {t('feedback.title')}
            </h3>
            <p className="mt-3 max-w-md text-ink-muted">{t('feedback.body')}</p>
          </div>
          <figure
            aria-hidden
            className="rounded-2xl border border-hairline-strong bg-surface p-4 sm:p-5"
          >
            <figcaption className="flex items-baseline justify-between font-mono text-[11px] uppercase tracking-wider text-ink-muted">
              <span>{t('feedback.chart')}</span>
              <span>{t('feedback.unknown')}</span>
            </figcaption>
            <div className="mt-4 flex h-28 items-end gap-2 border-b border-hairline-strong">
              {[46, 72, 38, 88, 60, 30, 76, 52].map((h, i) => (
                <div
                  key={i}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <span className="font-display text-sm font-semibold text-ink-muted transition-transform duration-500 group-hover:-translate-y-1">
                    ?
                  </span>
                  <span
                    className="w-full rounded-t-md border border-b-0 border-dashed border-ink/30 transition-[height] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ height: `${h * 0.55}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <span key={n} className="flex-1 text-center font-mono text-[10px] text-ink-muted">
                  {n}
                </span>
              ))}
            </div>
          </figure>
        </article>
      </Reveal>
    </ul>
  );
}

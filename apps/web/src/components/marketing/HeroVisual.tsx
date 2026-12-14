import { getTranslations } from 'next-intl/server';

const ANSWERS = [
  { key: 'phoneA', letter: 'A', className: 'bg-answer-a text-night' },
  { key: 'phoneB', letter: 'B', className: 'bg-answer-b text-white' },
  { key: 'phoneC', letter: 'C', className: 'bg-answer-c text-white' },
  { key: 'phoneD', letter: 'D', className: 'bg-answer-d text-white' },
] as const;

/** Illustrative sample only: a student's question screen (S4) next to the projector podium (P3). */
export async function HeroVisual() {
  const t = await getTranslations('landing.hero');

  const podium = [
    { name: t('podiumSecond'), points: 1180, place: 2, bar: 'h-16 bg-on-night text-night' },
    { name: t('podiumFirst'), points: 1240, place: 1, bar: 'h-24 bg-amber text-on-amber' },
    { name: t('podiumThird'), points: 1050, place: 3, bar: 'h-10 bg-[#E9B48A] text-night' },
  ];

  return (
    <div role="img" aria-label={t('visualLabel')} className="relative mx-auto w-full max-w-lg">
      {/* Projector */}
      <div
        aria-hidden
        className="rounded-card-lg bg-night p-5 pb-0 text-white shadow-xl sm:p-6 sm:pb-0"
      >
        <p className="font-heading text-lg font-bold">{t('podiumTitle')}</p>
        <div className="mt-4 flex items-end justify-center gap-3 sm:justify-start sm:pr-44">
          {podium.map((p) => (
            <div key={p.place} className="flex min-w-0 max-w-24 flex-1 flex-col items-center">
              <span className="max-w-full truncate text-sm font-semibold">{p.name}</span>
              <span className="text-xs text-on-night">
                {t('podiumPoints', { points: p.points })}
              </span>
              <span
                className={`mt-2 flex w-full justify-center rounded-t-xl pt-1 font-heading text-2xl font-bold ${p.bar}`}
              >
                {p.place}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Phone */}
      <div
        aria-hidden
        className="absolute -bottom-10 right-0 hidden w-40 rounded-[28px] border-4 border-text bg-night p-3 text-white shadow-2xl sm:-right-4 sm:block sm:w-44"
      >
        <div className="flex items-center justify-between text-[10px] text-on-night">
          <span>{t('phoneQuestion')}</span>
          <span>0:18</span>
        </div>
        <div className="mt-1.5 h-1 rounded-full bg-white/20">
          <div className="h-1 w-3/5 rounded-full bg-amber" />
        </div>
        <p className="mt-3 rounded-xl bg-white p-2 text-[11px] font-semibold leading-snug text-text">
          {t('phoneText')}
        </p>
        <div className="mt-2 grid grid-cols-1 gap-1.5">
          {ANSWERS.map((a) => (
            <span
              key={a.key}
              className={`flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-bold ${a.className}`}
            >
              <span className="flex size-4 shrink-0 items-center justify-center rounded bg-white/25">
                {a.letter}
              </span>
              <span className="min-w-0 truncate">{t(a.key)}</span>
            </span>
          ))}
        </div>
        <span className="mt-2 block rounded-lg bg-amber py-1.5 text-center text-[10px] font-bold text-on-amber">
          {t('phoneConfirm')}
        </span>
      </div>
    </div>
  );
}

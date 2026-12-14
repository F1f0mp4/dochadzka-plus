'use client';
import { Check, RotateCcw, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

/*
 * Illustrative mini-demo for the hero: one quiz question (S4) and the live ranking (P3).
 * Pure client state, no network. Points follow the product rule loosely: a correct answer earns
 * a base plus a speed bonus; speed only moves the ranking, it never decides attendance.
 */

const SECONDS = 30;
const CORRECT = 0;
const BASE = 500;
const SPEED_BONUS = 500;
const YOU_START = 640;

const OPTIONS = [
  { key: 'phoneA', letter: 'A', tile: 'bg-answer-a text-ink' },
  { key: 'phoneB', letter: 'B', tile: 'bg-answer-b text-white' },
  { key: 'phoneC', letter: 'C', tile: 'bg-answer-c text-white' },
  { key: 'phoneD', letter: 'D', tile: 'bg-answer-d text-white' },
] as const;

type Phase = 'waiting' | 'running' | 'answered' | 'timeout';
type Player = { id: string; name: string; points: number; you?: boolean };

const ROW = 56; // px per leaderboard slot

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Animates a number towards its target (instantly under reduced motion). */
function useCountUp(target: number, duration = 750) {
  const [value, setValue] = useState(target);
  const shown = useRef(target);
  useEffect(() => {
    const from = shown.current;
    if (from === target) return;
    const length = prefersReducedMotion() ? 0 : duration; // reduced motion: jump in one frame
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const p = length === 0 ? 1 : Math.min(1, (now - start) / length);
      const eased = 1 - Math.pow(1 - p, 4);
      shown.current = Math.round(from + (target - from) * eased);
      setValue(shown.current);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

function Points({ value, label }: { value: number; label: (n: number) => string }) {
  const n = useCountUp(value);
  return <span className="font-mono tabular-nums">{label(n)}</span>;
}

export function HeroDemo() {
  const t = useTranslations('landing.hero');
  const root = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);

  const [phase, setPhase] = useState<Phase>('waiting');
  const [deadline, setDeadline] = useState(0);
  const [remaining, setRemaining] = useState(SECONDS);
  const [choice, setChoice] = useState<number | null>(null);
  const [gain, setGain] = useState(0);

  // Start the clock only once the demo is actually on screen.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setDeadline(Date.now() + SECONDS * 1000);
          setPhase((p) => (p === 'waiting' ? 'running' : p));
          io.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      const left = Math.max(0, (deadline - Date.now()) / 1000);
      setRemaining(left);
      if (left <= 0) setPhase('timeout');
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, deadline]);

  // Subtle depth: the ranking and the grid drift at different speeds while the hero scrolls.
  useEffect(() => {
    // Desktop only, and capped, so the ranking's header never slides under the quiz card.
    if (prefersReducedMotion() || !window.matchMedia('(min-width: 1024px)').matches) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const y = Math.min(window.scrollY, 400);
        if (board.current) board.current.style.transform = `translate3d(0, ${y * -0.04}px, 0)`;
        if (backdrop.current) backdrop.current.style.transform = `translate3d(0, ${y * 0.08}px, 0)`;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  const answer = useCallback(
    (i: number) => {
      if (phase === 'answered' || phase === 'timeout') return;
      const left = phase === 'running' ? Math.max(0, (deadline - Date.now()) / 1000) : SECONDS;
      setRemaining(left);
      setChoice(i);
      setGain(i === CORRECT ? Math.round(BASE + SPEED_BONUS * (left / SECONDS)) : 0);
      setPhase('answered');
    },
    [phase, deadline],
  );

  const retry = () => {
    setChoice(null);
    setGain(0);
    setRemaining(SECONDS);
    setDeadline(Date.now() + SECONDS * 1000);
    setPhase('running');
  };

  const players: Player[] = [
    { id: 'first', name: t('podiumFirst'), points: 1240 },
    { id: 'second', name: t('podiumSecond'), points: 1180 },
    { id: 'third', name: t('podiumThird'), points: 1050 },
    { id: 'you', name: t('you'), points: YOU_START + gain, you: true },
  ];
  const ranked = [...players].sort((a, b) => b.points - a.points || (a.you ? 1 : b.you ? -1 : 0));
  const rankOf = (id: string) => ranked.findIndex((p) => p.id === id);
  const yourRank = rankOf('you') + 1;

  const done = phase === 'answered' || phase === 'timeout';
  const shownSeconds = Math.ceil(remaining);
  const urgent = phase === 'running' && remaining <= 10;
  const pts = (n: number) => t('podiumPoints', { points: n });

  return (
    <div ref={root} className="relative mx-auto w-full max-w-[540px] lg:mx-0 lg:ml-auto">
      {/* Grid backdrop, drifting slower than the page */}
      <div
        ref={backdrop}
        aria-hidden
        className="l-grid pointer-events-none absolute -inset-x-16 -inset-y-12 -z-10 will-change-transform"
      />

      <section
        aria-label={t('visualLabel')}
        className="relative z-10 rounded-[22px] border border-hairline-strong bg-surface p-5 shadow-[0_1px_0_rgb(17_18_22/0.04),0_30px_60px_-30px_rgb(17_18_22/0.35)] sm:p-6"
      >
        <header className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-ink px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-wider text-paper">
            <span aria-hidden className="l-live-dot size-1.5 rounded-full bg-lime" />
            {t('liveDemo')}
          </span>
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            {t('phoneQuestion')}
          </span>
        </header>

        {/* Countdown */}
        <div className="mt-5 flex items-center gap-3" aria-hidden>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-deep">
            <div
              className={`h-full origin-left rounded-full transition-[transform,background-color] duration-100 ease-linear ${
                urgent ? 'bg-signal' : 'bg-ink'
              }`}
              style={{ transform: `scaleX(${remaining / SECONDS})` }}
            />
          </div>
          <span
            className={`shrink-0 text-right font-mono whitespace-nowrap text-xs tabular-nums ${urgent ? 'text-signal' : 'text-ink-muted'}`}
          >
            {t('timeLeft', { seconds: shownSeconds })}
          </span>
        </div>

        <p
          id="demo-question"
          className="mt-4 font-display text-[1.45rem] leading-[1.15] font-semibold tracking-[-0.03em] text-balance sm:text-2xl"
        >
          {t('phoneText')}
        </p>

        <div
          role="group"
          aria-labelledby="demo-question"
          className="mt-5 grid gap-2.5 sm:grid-cols-2"
        >
          {OPTIONS.map((o, i) => {
            const picked = choice === i;
            const isCorrect = i === CORRECT;
            const state = !done
              ? 'idle'
              : picked && isCorrect
                ? 'right'
                : picked
                  ? 'wrong'
                  : isCorrect
                    ? 'reveal'
                    : 'muted';
            const look = {
              idle: 'border-hairline-strong bg-surface hover:border-ink hover:-translate-y-px',
              right: 'border-ink bg-lime',
              wrong: 'border-signal bg-[#fff1eb]',
              reveal: 'border-ink border-dashed bg-surface',
              muted: 'border-hairline bg-surface opacity-55',
            }[state];
            return (
              <button
                key={o.key}
                type="button"
                onClick={() => answer(i)}
                disabled={done}
                aria-pressed={picked}
                className={`group flex min-h-14 items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left text-[15px] font-medium transition-[transform,background-color,border-color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:cursor-default ${look}`}
              >
                <span
                  aria-hidden
                  className={`flex size-8 shrink-0 items-center justify-center rounded-[9px] font-mono text-sm font-semibold ${o.tile}`}
                >
                  {o.letter}
                </span>
                <span className="min-w-0 flex-1 leading-snug">{t(o.key)}</span>
                {state === 'right' && <Check aria-hidden className="l-pop size-5 shrink-0" />}
                {state === 'wrong' && (
                  <X aria-hidden className="l-pop size-5 shrink-0 text-signal" />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex min-h-11 flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
          <p aria-live="polite" className="text-sm">
            {phase === 'answered' ? (
              <span
                key={`${choice}`}
                className="l-pop inline-flex flex-wrap items-baseline gap-x-2"
              >
                <strong className={choice === CORRECT ? 'text-ink' : 'text-signal'}>
                  {choice === CORRECT ? t('correct') : t('wrong')}
                </strong>
                <span className="rounded-md bg-ink px-1.5 py-0.5 font-mono text-xs text-lime tabular-nums">
                  {t('delta', { points: gain })}
                </span>
                <span className="text-ink-muted">{t('rankLine', { rank: yourRank })}</span>
              </span>
            ) : phase === 'timeout' ? (
              <strong className="l-pop inline-block text-signal">{t('timeUp')}</strong>
            ) : (
              <span className="text-ink-muted">{t('demoHint')}</span>
            )}
          </p>
          {done && (
            <button
              type="button"
              onClick={retry}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-hairline-strong px-4 text-sm font-medium transition-transform hover:border-ink active:scale-[0.98]"
            >
              <RotateCcw aria-hidden className="size-4" />
              {t('retry')}
            </button>
          )}
        </div>
      </section>

      {/* Live ranking — the projector view */}
      <div ref={board} className="relative -mt-5 ml-auto w-[92%] will-change-transform sm:w-[84%]">
        <div className="l-grid-dark rounded-b-[22px] rounded-t-[10px] bg-ink px-5 pt-9 pb-5 text-paper shadow-[0_30px_60px_-30px_rgb(17_18_22/0.6)] sm:px-6">
          <div className="flex items-baseline justify-between">
            <p className="font-display text-xl font-semibold tracking-tight">{t('podiumTitle')}</p>
            <p className="font-mono text-[11px] uppercase tracking-wider text-paper/55">
              {t('leaderboardLabel')}
            </p>
          </div>

          {/* Visual list: fixed DOM order, rows slide to their rank. */}
          <div aria-hidden className="relative mt-4" style={{ height: ROW * players.length + 12 }}>
            {/* Top-3 cut line */}
            <div
              className="absolute inset-x-0 border-t border-dashed border-paper/25"
              style={{ top: ROW * 3 + 4 }}
            />
            {players.map((p) => {
              const r = rankOf(p.id);
              return (
                <div
                  key={p.id}
                  className="absolute inset-x-0 top-0 flex h-12 items-center gap-3 rounded-xl px-3 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    transform: `translate3d(0, ${r * ROW + (r >= 3 ? 12 : 0)}px, 0)`,
                    background: p.you ? 'rgb(212 255 58 / 0.12)' : 'rgb(247 246 242 / 0.04)',
                    boxShadow: p.you ? 'inset 0 0 0 1px rgb(212 255 58 / 0.5)' : undefined,
                  }}
                >
                  <span
                    className={`flex size-7 items-center justify-center rounded-lg font-display text-sm font-bold tabular-nums ${
                      r === 0 ? 'bg-lime text-ink' : 'bg-paper/10 text-paper'
                    }`}
                  >
                    {r + 1}
                  </span>
                  <span
                    className={`min-w-0 flex-1 truncate text-[15px] ${p.you ? 'font-semibold text-lime' : ''}`}
                  >
                    {p.name}
                  </span>
                  <span className="text-sm text-paper/80">
                    <Points value={p.points} label={pts} />
                  </span>
                </div>
              );
            })}
          </div>

          {/* Same ranking for screen readers, in rank order. */}
          <ol className="sr-only" aria-label={t('leaderboardLabel')}>
            {ranked.map((p) => (
              <li key={p.id}>
                {p.name}: {pts(p.points)}
              </li>
            ))}
          </ol>

          <p className="mt-3 text-xs leading-relaxed text-paper/55">{t('demoNote')}</p>
        </div>
      </div>
    </div>
  );
}

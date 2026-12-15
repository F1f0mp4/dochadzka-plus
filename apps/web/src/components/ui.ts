/**
 * Shared class names for the app's primitives, in the landing page's editorial look: pill buttons,
 * hairline cards, mono eyebrows. Tokens come from @dochadzka/ui/theme.css and globals.css.
 */
const ease =
  'transition-[transform,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]';

export const btn = {
  primary: `group inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-paper ${ease} hover:bg-black active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100`,
  secondary: `inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-hairline-strong bg-surface px-5 text-sm font-medium text-ink ${ease} hover:border-ink active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-hairline-strong disabled:active:scale-100`,
  ghost: `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium text-ink-muted ${ease} hover:bg-paper-deep hover:text-ink`,
  /** The accent action: lime with ink text. Use once per screen at most. */
  lime: `group inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-lime px-5 text-sm font-semibold text-ink ${ease} hover:bg-lime-deep active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45`,
};

export const card = 'rounded-card-lg border border-hairline-strong bg-surface p-6';

/** A card that reads as the hero of its screen: ink background, paper text. */
export const cardInk = 'on-dark rounded-card-lg border border-ink bg-ink p-6 text-paper';

export const input =
  'min-h-11 w-full rounded-button border border-hairline-strong bg-surface px-3.5 text-base text-ink transition-colors placeholder:text-ink-muted hover:border-ink/40 focus:border-ink focus:outline-none disabled:opacity-60';

/** Mono, uppercase label used above headings and on stat cards. */
export const eyebrow = 'font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted';

/** Big numbers on stat cards. */
export const stat =
  'font-display text-5xl leading-none font-semibold tracking-[-0.04em] tabular-nums';

const chipBase = 'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium';
export const chip = {
  neutral: `${chipBase} border border-hairline-strong text-ink-muted`,
  primary: `${chipBase} bg-paper-deep text-ink`,
  lime: `${chipBase} bg-lime text-ink`,
  ink: `${chipBase} bg-ink text-paper`,
  success: `${chipBase} bg-success-soft text-success`,
  warning: `${chipBase} bg-amber-soft text-on-amber-soft`,
  danger: `${chipBase} bg-danger-soft text-danger`,
};

/** Inline notice strip (locked lesson, connection lost…). */
export const notice = {
  warning: 'rounded-card border border-amber/40 bg-amber-soft px-4 py-3 text-sm text-on-amber-soft',
  danger: 'rounded-card border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger',
  success: 'rounded-card border border-success/25 bg-success-soft px-4 py-3 text-sm text-success',
};

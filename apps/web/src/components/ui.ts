/** Shared class names for the few primitives Phase 1 needs (tokens come from @dochadzka/ui/theme.css). */
export const btn = {
  primary:
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-button bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50',
  secondary:
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-button border border-input-border bg-surface px-4 text-sm font-semibold text-text hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50',
  ghost:
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-button px-3 text-sm font-medium text-text-secondary hover:bg-primary-soft hover:text-primary',
};

export const card = 'rounded-card-lg border border-border bg-surface p-5';

export const input =
  'min-h-11 w-full rounded-button border border-input-border bg-surface px-3 text-base text-text placeholder:text-text-secondary focus:border-primary focus:outline-none';

export const chip = {
  neutral:
    'inline-flex items-center rounded-full bg-bg px-2.5 py-1 text-xs font-semibold text-text-secondary',
  primary:
    'inline-flex items-center rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary',
  success:
    'inline-flex items-center rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-success',
  warning:
    'inline-flex items-center rounded-full bg-amber-soft px-2.5 py-1 text-xs font-semibold text-on-amber-soft',
  danger:
    'inline-flex items-center rounded-full bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger',
};

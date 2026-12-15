import type { ReactNode } from 'react';
import { eyebrow } from './ui';

/** "Dochádzka" + a lime "+" tile, as on the landing page. */
export function Wordmark({ brand, className = 'text-xl' }: { brand: string; className?: string }) {
  const plus = brand.endsWith('+');
  return (
    <span className={`font-display font-bold tracking-[-0.04em] ${className}`}>
      {plus ? brand.slice(0, -1) : brand}
      {plus && (
        <span className="ml-0.5 inline-flex size-[1.05em] translate-y-[-0.08em] items-center justify-center rounded-[5px] bg-lime align-middle text-[0.8em] leading-none text-ink">
          +
        </span>
      )}
    </span>
  );
}

/** Mono eyebrow with a short hairline: "01 ——". */
export function Eyebrow({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <p className={`flex items-center gap-3 ${eyebrow} ${dark ? 'text-paper/55' : ''}`}>
      <span>{children}</span>
      <span aria-hidden className={`h-px w-10 ${dark ? 'bg-paper/25' : 'bg-hairline-strong'}`} />
    </p>
  );
}

/** Screen title block: eyebrow, display heading, optional lead and actions on the right. */
export function PageHeader({
  id,
  kicker,
  title,
  lead,
  children,
}: {
  id?: string;
  kicker?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="mb-10 flex flex-col gap-6 border-b border-hairline pb-8 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {kicker && <Eyebrow>{kicker}</Eyebrow>}
        <h1
          id={id}
          className="mt-3 font-display text-[clamp(2rem,3.6vw,3rem)] leading-[1.02] font-semibold tracking-[-0.04em]"
        >
          {title}
        </h1>
        {lead && <p className="mt-3 max-w-[60ch] text-ink-muted">{lead}</p>}
      </div>
      {children && <div className="flex flex-wrap items-start gap-2">{children}</div>}
    </header>
  );
}

/** Thin horizontal meter. `tone` picks the fill. */
export function Meter({
  value,
  label,
  tone = 'ink',
  marker,
  dark = false,
}: {
  value: number;
  label: string;
  tone?: 'ink' | 'lime' | 'danger';
  marker?: number;
  dark?: boolean;
}) {
  const fill =
    tone === 'lime'
      ? dark
        ? 'bg-lime'
        : 'bg-lime-deep'
      : tone === 'danger'
        ? 'bg-danger'
        : dark
          ? 'bg-paper'
          : 'bg-ink';
  return (
    <div
      className={`relative h-1.5 rounded-full ${dark ? 'bg-paper/15' : 'bg-track'}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
    >
      <div
        className={`h-full rounded-full ${fill} transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
      {marker !== undefined && (
        <span
          aria-hidden
          className={`absolute -top-1 h-3.5 w-px ${dark ? 'bg-paper' : 'bg-ink'}`}
          style={{ left: `${marker}%` }}
        />
      )}
    </div>
  );
}

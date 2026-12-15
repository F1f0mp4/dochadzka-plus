'use client';
import type { DemoRole } from '@dochadzka/shared/demo';
import { ArrowUpRight, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { createClient } from '@/lib/supabase/client';

const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

/** Card surface: lifts on hover, a soft spotlight follows the pointer (--x/--y set on move). */
const card =
  'group relative isolate flex min-h-52 flex-col overflow-hidden rounded-[22px] p-5 text-left transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 active:translate-y-0 active:scale-[0.985] disabled:cursor-wait';

function spotlight(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--x', `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty('--y', `${e.clientY - r.top}px`);
}

/** Teacher preview: the projector podium (2 · 1 · 3), bars rising in a loop. */
function PodiumScene() {
  const bars = [
    { h: 'h-[62%]', place: 2, d: 150 },
    { h: 'h-full', place: 1, d: 0 },
    { h: 'h-[44%]', place: 3, d: 300 },
  ];
  return (
    <span aria-hidden className="flex h-20 items-end justify-center gap-2">
      {bars.map((b) => (
        <span key={b.place} className={`flex w-10 ${b.h} flex-col justify-end`}>
          <span
            className={`l-demo-bar flex w-full flex-1 items-start justify-center rounded-t-lg pt-1 font-mono text-xs font-semibold ${
              b.place === 1 ? 'bg-lime text-on-lime' : 'bg-paper/15 text-paper'
            }`}
            style={delay(b.d)}
          >
            {b.place}
          </span>
        </span>
      ))}
    </span>
  );
}

/** Student preview: the four answer buttons, a selection hopping between them. */
function AnswersScene() {
  const answers = [
    { key: 'A', bg: 'bg-answer-a' },
    { key: 'B', bg: 'bg-answer-b' },
    { key: 'C', bg: 'bg-answer-c' },
    { key: 'D', bg: 'bg-answer-d' },
  ];
  return (
    <span aria-hidden className="grid h-20 grid-cols-2 gap-1.5">
      {answers.map((a, i) => (
        <span
          key={a.key}
          className={`l-demo-pick flex items-center rounded-lg ${a.bg} px-2.5 font-mono text-xs font-semibold text-white`}
          style={delay(i * 900)}
        >
          {a.key}
        </span>
      ))}
    </span>
  );
}

function CardBody({
  scene,
  label,
  body,
  cta,
  busy,
  dark,
}: {
  scene: ReactNode;
  label: string;
  body: string;
  cta: string;
  busy: boolean;
  dark: boolean;
}) {
  return (
    <>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: `radial-gradient(220px circle at var(--x, 50%) var(--y, 50%), ${
            dark ? 'rgb(212 255 58 / 0.16)' : 'rgb(255 255 255 / 0.55)'
          }, transparent 70%)`,
        }}
      />
      <span
        className={`block rounded-2xl p-3 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] ${
          dark ? 'bg-paper/5' : 'bg-ink/[0.06]'
        }`}
      >
        {scene}
      </span>
      <span className="mt-4 block font-display text-2xl leading-none font-semibold tracking-tight">
        {label}
      </span>
      <span
        className={`mt-1.5 block text-sm leading-snug ${dark ? 'text-paper/70' : 'text-ink/70'}`}
      >
        {body}
      </span>
      <span className="mt-auto flex items-center justify-between pt-4 text-sm font-medium">
        <span>{cta}</span>
        <span
          className={`flex size-10 items-center justify-center rounded-full transition-[transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:rotate-45 ${
            dark ? 'bg-lime text-on-lime' : 'bg-ink text-paper'
          }`}
        >
          {busy ? (
            <Loader2 aria-hidden className="size-5 animate-spin" />
          ) : (
            <ArrowUpRight aria-hidden className="size-5" />
          )}
        </span>
      </span>
    </>
  );
}

/**
 * One-click sign-in to the two sandboxed demo accounts (landing hero).
 * Teacher → signs in here and opens /app. Student → opens the student web app, which signs in
 * itself (`?demo=1`, see apps/mobile/src/lib/auth.tsx).
 */
export function DemoAccounts() {
  const t = useTranslations('landing.demo');
  const router = useRouter();
  const [busy, setBusy] = useState<DemoRole | null>(null);
  const [error, setError] = useState(false);

  async function signInTeacher() {
    setError(false);
    setBusy('teacher');
    try {
      const res = await fetch('/api/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'teacher' }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const tokens = (await res.json()) as { access_token: string; refresh_token: string };
      const { error: err } = await createClient().auth.setSession(tokens);
      if (err) throw err;
      router.push('/app');
      router.refresh();
    } catch {
      setError(true);
      setBusy(null);
    }
  }

  return (
    <div className="@container">
      <p className="flex items-center gap-2 font-mono text-xs tracking-wider text-ink-muted uppercase">
        <span aria-hidden className="relative flex size-2">
          <span className="l-demo-ping absolute inset-0 rounded-full bg-lime-deep" />
          <span className="relative size-2 rounded-full bg-lime-deep" />
        </span>
        {t('eyebrow')}
      </p>
      <p className="mt-2 font-display text-xl font-semibold tracking-tight">{t('title')}</p>
      <p className="mt-1 text-sm leading-relaxed text-ink-muted">{t('hint')}</p>

      <div className="mt-5 grid gap-3 @lg:grid-cols-2">
        <button
          type="button"
          onClick={() => void signInTeacher()}
          onPointerMove={spotlight}
          disabled={busy !== null}
          aria-busy={busy === 'teacher'}
          className={`${card} l-enter bg-ink text-paper hover:shadow-[0_18px_40px_-18px_rgb(17_18_22/0.6)]`}
          style={delay(420)}
        >
          <CardBody
            dark
            scene={<PodiumScene />}
            label={t('teacher.label')}
            body={t('teacher.body')}
            cta={busy === 'teacher' ? t('loading') : t('teacher.cta')}
            busy={busy === 'teacher'}
          />
        </button>

        {/* The Expo web export is not a Next route: a plain link, which signs in by itself. */}
        <a
          href="/student?demo=1"
          onPointerMove={spotlight}
          onClick={() => setBusy('student')}
          className={`${card} l-enter bg-lime text-on-lime hover:shadow-[0_18px_40px_-18px_rgb(150_190_0/0.7)]`}
          style={delay(500)}
        >
          <CardBody
            dark={false}
            scene={<AnswersScene />}
            label={t('student.label')}
            body={t('student.body')}
            cta={busy === 'student' ? t('loading') : t('student.cta')}
            busy={busy === 'student'}
          />
        </a>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-danger">
          {t('failed')}
        </p>
      )}
    </div>
  );
}

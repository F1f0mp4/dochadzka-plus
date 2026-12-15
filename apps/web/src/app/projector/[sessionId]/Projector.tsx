'use client';
import { Maximize, Pause } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { remainingMs, type TeacherSessionState } from '@dochadzka/shared/schemas';
import { joinLink, QrCode } from '@/components/quiz/QrCode';
import { useNow, useTeacherSession } from '@/components/quiz/useTeacherSession';
import { podiumAction } from '@/app/(teacher)/app/lessons/[id]/quiz-actions';
import type { PodiumEntry } from '@/server/quiz';

export function Projector({
  initial,
  subject,
}: {
  initial: TeacherSessionState;
  subject?: string;
}) {
  const t = useTranslations('teacher.projector');
  const { state, receivedAt } = useTeacherSession(initial.id, initial);
  const now = useNow();

  const fullscreen = () =>
    void document.documentElement.requestFullscreen?.().catch(() => undefined);

  return (
    <main className="no-grain on-dark relative flex min-h-screen flex-col bg-ink text-paper">
      <div aria-hidden className="l-grid-dark pointer-events-none absolute inset-0" />
      <button
        type="button"
        onClick={fullscreen}
        className="absolute top-4 right-4 z-10 inline-flex min-h-11 items-center gap-2 rounded-full border border-paper/20 px-4 font-mono text-xs tracking-wider text-paper/70 uppercase opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100"
      >
        <Maximize size={18} aria-hidden="true" />
        {t('fullscreen')}
      </button>
      <div className="relative mx-auto flex w-full max-w-[177.78vh] flex-1 flex-col items-center justify-center p-[4vh]">
        {state.status === 'lobby' && (
          <JoinScreen state={state} receivedAt={receivedAt} now={now} subject={subject} />
        )}
        {state.status === 'running' && (
          <RunningScreen state={state} receivedAt={receivedAt} now={now} />
        )}
        {(state.status === 'finished' || state.status === 'confirmed') &&
          (state.show_podium && state.results_ready ? (
            <PodiumScreen sessionId={state.id} total={state.group_size} />
          ) : (
            <div className="text-center">
              <h1 className="font-display text-[9vh] font-semibold tracking-[-0.04em]">
                {t('finished')}
              </h1>
              <p className="mt-4 text-[3.5vh] text-paper/65">{t('resultsSoon')}</p>
            </div>
          ))}
      </div>
    </main>
  );
}

type ScreenProps = { state: TeacherSessionState; receivedAt: number; now: number };

/** P1 — huge QR + rotating code + live join counter. */
export function JoinScreen({
  state,
  receivedAt,
  now,
  subject,
}: ScreenProps & { subject?: string }) {
  const t = useTranslations('teacher.projector');
  const tl = useTranslations('teacher.live');
  const codeLeft = Math.ceil(
    remainingMs(state.code_expires_at, state.server_now, receivedAt, now) / 1000,
  );
  return (
    <div className="grid w-full grid-cols-[auto_1fr] items-center gap-[6vh]">
      {state.code && (
        <QrCode
          value={joinLink(state.code)}
          label={tl('qrLabel')}
          className="h-[62vh] rounded-[3vh] p-[2vh]"
        />
      )}
      <div>
        <p className="flex items-center gap-[1.5vh] font-mono text-[2vh] tracking-wider text-paper/55 uppercase">
          <span className="l-live-dot size-[1.4vh] rounded-full bg-lime" aria-hidden />
          {subject}
        </p>
        <h1 className="mt-[2vh] font-display text-[8vh] leading-[0.95] font-semibold tracking-[-0.045em]">
          {t('join')}
        </h1>
        <p className="mt-[1.5vh] text-[3vh] text-paper/65">{t('scanOrType')}</p>
        <p
          className="mt-[4vh] font-display text-[17vh] leading-none font-semibold tracking-[0.06em] whitespace-nowrap text-lime tabular-nums"
          aria-live="polite"
        >
          {state.code ? `${state.code.slice(0, 3)} ${state.code.slice(3)}` : '—'}
        </p>
        <div
          className="mt-[2vh] h-[0.8vh] w-[40vh] overflow-hidden rounded-full bg-paper/15"
          aria-hidden="true"
        >
          <div
            className="h-full bg-lime transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${(codeLeft / 30) * 100}%` }}
          />
        </div>
        <p
          className="mt-[5vh] border-t border-paper/15 pt-[3vh] font-display text-[6vh] font-semibold tracking-[-0.03em]"
          aria-live="polite"
        >
          {t('joined', { count: state.participants.length })}
        </p>
      </div>
    </div>
  );
}

/** P2 — only the question number and countdown; questions stay on the phones. */
export function RunningScreen({ state, receivedAt, now }: ScreenProps) {
  const t = useTranslations('teacher.projector');
  const paused = state.paused_remaining_ms !== null;
  const left = paused
    ? state.paused_remaining_ms!
    : remainingMs(state.question_deadline, state.server_now, receivedAt, now);
  const total = state.settings.seconds_per_question * 1000;
  const answered = state.participants.filter((p) => p.answered_current).length;
  const seconds = Math.ceil(left / 1000);
  return (
    <div className="flex w-full flex-col items-center text-center">
      <p className="font-mono text-[3vh] tracking-wider text-paper/60 uppercase">
        {t('question', { n: state.current_index + 1, total: state.total })}
      </p>
      <p
        className={`mt-[2vh] font-display text-[36vh] leading-none font-semibold tracking-[-0.05em] tabular-nums ${seconds <= 5 && !paused ? 'text-signal' : ''}`}
        aria-live="off"
      >
        {paused ? <Pause className="inline size-[24vh]" aria-label={t('paused')} /> : seconds}
      </p>
      <div
        className="mt-[3vh] h-[1.4vh] w-[70%] overflow-hidden rounded-full bg-paper/15"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full bg-lime transition-[width] duration-300 ease-linear motion-reduce:transition-none"
          style={{ width: `${(left / total) * 100}%` }}
        />
      </div>
      <p className="mt-[4vh] text-[3.5vh] text-paper/65">{paused ? t('paused') : t('onPhones')}</p>
      <p
        className="mt-[2vh] font-display text-[6vh] font-semibold tracking-[-0.03em]"
        aria-live="polite"
      >
        {t('answered', { answered, total: state.participants.length })}
      </p>
    </div>
  );
}

/** P3 — podium: 2 left, 1 centre (highest), 3 right. Rises in unless the user prefers reduced motion. */
function PodiumScreen({ sessionId, total }: { sessionId: string; total: number }) {
  const [data, setData] = useState<{ podium: PodiumEntry[]; present: number } | null>(null);
  useEffect(() => {
    let alive = true;
    podiumAction(sessionId).then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [sessionId]);
  if (!data) return null;
  return <PodiumView podium={data.podium} present={data.present} total={total} />;
}

export function PodiumView({
  podium,
  present,
  total,
}: {
  podium: PodiumEntry[];
  present: number;
  total: number;
}) {
  const t = useTranslations('teacher.projector');

  const slots = [
    { place: 2, height: '26vh', delay: '150ms', color: 'bg-paper text-ink' },
    { place: 1, height: '36vh', delay: '300ms', color: 'bg-lime text-ink' },
    { place: 3, height: '18vh', delay: '0ms', color: 'bg-paper/20 text-paper' },
  ];
  return (
    <div className="flex w-full flex-col items-center">
      <h1 className="font-display text-[7vh] font-semibold tracking-[-0.04em]">{t('top3')}</h1>
      <ol className="mt-[5vh] flex items-end gap-[3vh]">
        {slots.map((slot) => {
          const entry = podium[slot.place - 1];
          return (
            <li
              key={slot.place}
              className="flex w-[38vh] flex-col items-center motion-safe:animate-[rise_700ms_cubic-bezier(0.2,0.8,0.2,1)_both]"
              style={{
                animationDelay: slot.delay,
                order: slot.place === 1 ? 0 : slot.place === 2 ? -1 : 1,
              }}
            >
              {entry && (
                <>
                  <span
                    className="flex size-[12vh] items-center justify-center rounded-full border border-paper/25 font-display text-[4.5vh] font-semibold"
                    aria-hidden="true"
                  >
                    {entry.initials}
                  </span>
                  <span className="mt-[1.5vh] max-w-full truncate font-display text-[4.5vh] font-semibold tracking-[-0.03em]">
                    {entry.name}
                  </span>
                  <span className="font-mono text-[2.6vh] text-paper/65 tabular-nums">
                    {entry.scorePct} % · {t('points', { points: entry.points })}
                  </span>
                </>
              )}
              <span
                className={`mt-[2vh] flex w-full items-start justify-center rounded-t-[2vh] pt-[2vh] font-display text-[10vh] font-semibold ${slot.color}`}
                style={{ height: slot.height }}
              >
                {entry ? entry.rank : slot.place}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-[5vh] text-[3.5vh] text-paper/70">
        {t('gotAttendance', { present, total })}
      </p>
    </div>
  );
}

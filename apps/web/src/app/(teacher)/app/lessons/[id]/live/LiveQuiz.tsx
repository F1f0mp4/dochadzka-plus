'use client';
import { AlertTriangle, ExternalLink, Pause, Play, SkipForward, Square } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { remainingMs, type TeacherSessionState } from '@dochadzka/shared/schemas';
import { formatDuration } from '@dochadzka/shared/results';
import { joinLink, QrCode } from '@/components/quiz/QrCode';
import { useNow, useTeacherSession } from '@/components/quiz/useTeacherSession';
import { btn, card, cardInk, chip } from '@/components/ui';
import { controlAction } from '../quiz-actions';
import type { SessionAction } from '@/server/quiz';

export function LiveQuiz({
  lessonId,
  initial,
}: {
  lessonId: string;
  initial: TeacherSessionState;
}) {
  const t = useTranslations('teacher.live');
  const { state, receivedAt, offline } = useTeacherSession(initial.id, initial);
  const now = useNow();
  const [pending, start] = useTransition();
  const act = (action: SessionAction) =>
    start(async () => void (await controlAction(state.id, action)));

  const paused = state.paused_remaining_ms !== null;
  const left = paused
    ? state.paused_remaining_ms!
    : remainingMs(state.question_deadline, state.server_now, receivedAt, now);
  const codeLeft = Math.ceil(
    remainingMs(state.code_expires_at, state.server_now, receivedAt, now) / 1000,
  );
  const answeredNow = state.participants.filter((p) => p.answered_current).length;
  const live = state.status === 'lobby' || state.status === 'running';
  const showNames = state.settings.show_real_names;

  return (
    <div className="space-y-6">
      {offline && (
        <p
          role="status"
          className="rounded-card border border-amber/40 bg-amber-soft px-4 py-3 text-sm text-on-amber-soft"
        >
          {t('connection')}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {state.status === 'lobby' && (
          <button
            type="button"
            className={btn.lime}
            disabled={pending}
            onClick={() => act('start')}
          >
            <Play size={18} aria-hidden="true" />
            {t('start')}
          </button>
        )}
        {state.status === 'running' &&
          (paused ? (
            <button
              type="button"
              className={btn.primary}
              disabled={pending}
              onClick={() => act('resume')}
            >
              <Play size={18} aria-hidden="true" />
              {t('resume')}
            </button>
          ) : (
            <button
              type="button"
              className={btn.secondary}
              disabled={pending}
              onClick={() => act('pause')}
            >
              <Pause size={18} aria-hidden="true" />
              {t('pause')}
            </button>
          ))}
        {state.status === 'running' && (
          <button
            type="button"
            className={btn.secondary}
            disabled={pending}
            onClick={() => act('next')}
          >
            <SkipForward size={18} aria-hidden="true" />
            {t('next')}
          </button>
        )}
        {live && (
          <button
            type="button"
            className={`${btn.secondary} text-danger hover:border-danger`}
            disabled={pending}
            onClick={() => window.confirm(t('finishConfirm')) && act('finish')}
          >
            <Square size={16} aria-hidden="true" />
            {t('finish')}
          </button>
        )}
        <a
          href={`/projector/${state.id}`}
          target="_blank"
          rel="noopener"
          className={`${btn.secondary} ml-auto`}
        >
          <ExternalLink size={18} aria-hidden="true" />
          {t('openProjector')}
        </a>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="code-title"
          className={`${live && state.code ? `${cardInk} l-grid-dark` : card} flex flex-col items-center gap-5 text-center`}
        >
          {live && state.code ? (
            <>
              <h2
                id="code-title"
                className="font-mono text-[11px] font-medium tracking-wider text-paper/60 uppercase"
              >
                {t('joinCode')}
              </h2>
              <p
                className="font-display text-7xl leading-none font-semibold tracking-[0.06em] text-lime tabular-nums"
                aria-live="polite"
              >
                {state.code.slice(0, 3)} {state.code.slice(3)}
              </p>
              <div className="h-1 w-40 overflow-hidden rounded-full bg-paper/15" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-lime transition-[width] duration-300 motion-reduce:transition-none"
                  style={{ width: `${(codeLeft / 30) * 100}%` }}
                />
              </div>
              <QrCode
                value={joinLink(state.code)}
                label={t('qrLabel')}
                className="w-56 rounded-card p-3"
              />
              <p className="font-mono text-xs text-paper/60 tabular-nums">
                {t('codeRotates', { seconds: codeLeft })}
              </p>
            </>
          ) : (
            <>
              <h2 id="code-title" className="font-display text-3xl font-semibold">
                {t('finished')}
              </h2>
              {state.results_ready ? (
                <Link href={`/app/lessons/${lessonId}/results`} className={btn.primary}>
                  {t('showResults')}
                </Link>
              ) : (
                <p role="status" className="text-text-secondary">
                  {t('computing')}
                </p>
              )}
            </>
          )}
        </section>

        <section aria-labelledby="status-title" className={`${card} space-y-4`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="status-title" className="font-display text-3xl font-semibold">
              {state.status === 'lobby'
                ? t('lobby')
                : state.status === 'running'
                  ? t('question', { n: state.current_index + 1, total: state.total })
                  : t('finished')}
            </h2>
            {state.status === 'running' && (
              <span
                className={`font-mono text-3xl font-medium tabular-nums ${left < 5000 && !paused ? 'text-signal' : ''}`}
              >
                {paused ? t('paused') : formatDuration(left)}
              </span>
            )}
          </div>
          {state.status === 'running' && (
            <p className="text-text-secondary">
              {t('answered', { answered: answeredNow, total: state.participants.length })}
            </p>
          )}
          <p className="font-display text-lg font-semibold">
            {t('joined', { joined: state.participants.length, total: state.group_size })}
          </p>
          {state.flags > 0 && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-card border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger"
            >
              <AlertTriangle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
              {t('flags', { count: state.flags })}
            </p>
          )}
          {state.participants.length === 0 ? (
            <p className="text-sm text-text-secondary">{t('noneJoined')}</p>
          ) : (
            <ul
              className="flex max-h-56 flex-wrap gap-2 overflow-y-auto"
              aria-label={t('joined', {
                joined: state.participants.length,
                total: state.group_size,
              })}
            >
              {state.participants.map((p) => (
                <li
                  key={p.user_id}
                  className={
                    state.status === 'running' && p.answered_current ? chip.success : chip.neutral
                  }
                >
                  {p.full_name}
                  {p.nickname ? ` (${p.nickname})` : ''}
                </li>
              ))}
            </ul>
          )}
          {live && (
            <label className="flex items-start gap-3 border-t border-hairline pt-4 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-5 accent-primary"
                checked={showNames}
                disabled={pending}
                onChange={(e) => act(e.target.checked ? 'names_on' : 'names_off')}
              />
              <span>
                <span className="font-medium">{t('realNames')}</span>
                <span className="block text-text-secondary">{t('realNamesHint')}</span>
              </span>
            </label>
          )}
        </section>
      </div>

      {state.status !== 'lobby' && (
        <section aria-labelledby="perq-title" className={card}>
          <h2 id="perq-title" className="mb-5 font-display text-xl font-semibold">
            {t('perQuestion')}
          </h2>
          <ol className="space-y-3">
            {state.per_question.map((q) => {
              const total = Math.max(1, state.participants.length);
              return (
                <li
                  key={q.question_id}
                  className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 text-sm"
                >
                  <span className="font-mono text-xs text-ink-muted">
                    Q{String(q.position + 1).padStart(2, '0')}
                  </span>
                  <div className="h-2 overflow-hidden rounded-full bg-track" aria-hidden="true">
                    <div className="flex h-full">
                      <div className="bg-ink" style={{ width: `${(q.correct / total) * 100}%` }} />
                      <div
                        className="bg-ink/25"
                        style={{ width: `${((q.answered - q.correct) / total) * 100}%` }}
                      />
                    </div>
                  </div>
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {t('perQuestionValue', { answered: q.answered, correct: q.correct })}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}

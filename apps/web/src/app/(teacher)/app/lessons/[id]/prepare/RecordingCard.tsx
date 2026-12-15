'use client';
import { MAX_AUDIO_PART_BYTES, RECORDING_PART_SECONDS } from '@dochadzka/shared/schemas';
import { Loader2, Mic, Pause, Play, ShieldCheck, Square, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { createClient } from '@/lib/supabase/client';
import { btn, card, chip } from '@/components/ui';
import type { RecordingPart } from '@/server/recording';
import { deleteRecordingAction, processAudioPartAction, retryAudioPartAction } from '../actions';

type State = 'idle' | 'recording' | 'paused';
type Pending = { key: string; from: number; to: number };

/** Containers the transcription providers accept, in order of preference. */
const MIME_CANDIDATES = [
  { mime: 'audio/webm;codecs=opus', ext: 'webm' },
  { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
  { mime: 'audio/mp4', ext: 'm4a' },
] as const;
/** Speech needs little bandwidth; ~3 min parts stay around 1 MB. */
const BITS_PER_SECOND = 48_000;

export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * T3 card 2 — records the teacher's voice in the browser. Every RECORDING_PART_SECONDS the recorder
 * starts a new, self-contained file, which is uploaded to Storage and transcribed on the server while
 * recording continues. Timestamps continue across parts, pauses and later sessions.
 */
export function RecordingCard({
  lessonId,
  locked,
  parts,
  totalSec,
}: {
  lessonId: string;
  locked: boolean;
  parts: RecordingPart[];
  totalSec: number;
}) {
  const t = useTranslations('teacher.prepare.recording');
  const [state, setState] = useState<State>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();
  const [retrying, startRetry] = useTransition();

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const formatRef = useRef<(typeof MIME_CANDIDATES)[number] | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  /** Seconds recorded in this session (excludes pauses). */
  const elapsedRef = useRef(0);
  const partStartRef = useRef(0);
  const baseOffsetRef = useRef(0);
  /** End of the last session in this tab, in case the server has not stored its last part yet. */
  const lastEndRef = useRef(0);
  const sessionIdRef = useRef('');
  const partIndexRef = useRef(0);
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const errorText = useCallback(
    (code: string) =>
      code === 'notConfigured'
        ? t('notConfigured')
        : code === 'rateLimited'
          ? t('rateLimited')
          : t('uploadFailed'),
    [t],
  );

  /** Uploads one finished part and transcribes it; parts are handled one at a time, in order. */
  const enqueueUpload = useCallback(
    (blob: Blob, offsetSec: number, durationSec: number) => {
      const fmt = formatRef.current!;
      const key = `${sessionIdRef.current}-${partIndexRef.current++}`;
      const item = { key, from: offsetSec, to: offsetSec + durationSec };
      setPending((p) => [...p, item]);
      queueRef.current = queueRef.current.then(async () => {
        try {
          if (blob.size > MAX_AUDIO_PART_BYTES) throw new Error('part too large');
          const path = `${lessonId}/${key}.${fmt.ext}`;
          const contentType = fmt.mime.split(';')[0]!;
          const { error: uploadError } = await createClient()
            .storage.from('audio')
            .upload(path, blob, { contentType, upsert: false });
          if (uploadError) throw uploadError;
          const result = await processAudioPartAction(lessonId, {
            storagePath: path,
            mimeType: contentType,
            offsetSec,
            durationSec,
          });
          if (!result.ok) setError(errorText(result.error));
        } catch {
          setError(t('uploadFailed'));
        } finally {
          setPending((p) => p.filter((x) => x.key !== key));
        }
      });
    },
    [errorText, lessonId, t],
  );

  const startPart = useCallback(() => {
    const stream = streamRef.current!;
    const fmt = formatRef.current!;
    const recorder = new MediaRecorder(stream, {
      mimeType: fmt.mime,
      audioBitsPerSecond: BITS_PER_SECOND,
    });
    const chunks: Blob[] = [];
    const startedAt = elapsedRef.current;
    partStartRef.current = startedAt;
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      const duration = elapsedRef.current - startedAt;
      if (duration >= 1 && chunks.length > 0) {
        enqueueUpload(
          new Blob(chunks, { type: fmt.mime }),
          baseOffsetRef.current + startedAt,
          Math.round(duration * 10) / 10,
        );
      }
    };
    recorder.start();
    recorderRef.current = recorder;
  }, [enqueueUpload]);

  const releaseDevices = useCallback(() => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close();
    audioCtxRef.current = null;
    analyserRef.current = null;
    void wakeLockRef.current?.release();
    wakeLockRef.current = null;
  }, []);

  const start = async () => {
    setError(null);
    const fmt = MIME_CANDIDATES.find(
      (c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime),
    );
    if (!fmt || !navigator.mediaDevices?.getUserMedia) return setError(t('unsupported'));
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      return setError(t('micDenied'));
    }
    streamRef.current = stream;
    formatRef.current = fmt;
    sessionIdRef.current = crypto.randomUUID();
    partIndexRef.current = 0;
    baseOffsetRef.current = Math.max(totalSec, lastEndRef.current);
    elapsedRef.current = 0;
    setElapsed(0);

    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    audioCtxRef.current = ctx;
    analyserRef.current = analyser;
    wakeLockRef.current = await navigator.wakeLock?.request('screen').catch(() => null);

    startPart();
    setState('recording');
  };

  const pause = () => {
    recorderRef.current?.pause();
    setState('paused');
  };
  const resume = () => {
    recorderRef.current?.resume();
    setState('recording');
  };
  const stop = () => {
    lastEndRef.current = baseOffsetRef.current + elapsedRef.current;
    recorderRef.current?.stop();
    recorderRef.current = null;
    releaseDevices();
    setState('idle');
  };

  // Clock: counts only recorded time, and starts a new part every RECORDING_PART_SECONDS.
  useEffect(() => {
    if (state !== 'recording') return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      elapsedRef.current += (now - last) / 1000;
      last = now;
      setElapsed(elapsedRef.current);
      if (elapsedRef.current - partStartRef.current >= RECORDING_PART_SECONDS) {
        recorderRef.current?.stop();
        startPart();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [state, startPart]);

  // Live voice level, drawn as bars.
  useEffect(() => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser || state === 'idle') return;
    const g = canvas.getContext('2d')!;
    const data = new Uint8Array(analyser.fftSize);
    const bars = 48;
    const levels: number[] = Array(bars).fill(0);
    const color = getComputedStyle(canvas).color;
    let frame = 0;
    let tick = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      if (++tick % 4 !== 0) return;
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v - 128) / 128);
      levels.push(state === 'recording' ? Math.min(1, peak * 2.5) : 0);
      levels.shift();
      const { width, height } = canvas;
      g.clearRect(0, 0, width, height);
      g.fillStyle = color;
      const w = width / bars;
      levels.forEach((lv, i) => {
        const h = Math.max(2, lv * height);
        g.fillRect(i * w + 1, (height - h) / 2, w - 2, h);
      });
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [state]);

  // Don't lose a recording by closing the tab; release the microphone when leaving the page.
  useEffect(() => {
    if (state === 'idle') return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = t('leaveWarning');
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [state, t]);
  useEffect(
    () => () => {
      recorderRef.current?.stop();
      releaseDevices();
    },
    [releaseDevices],
  );

  const transcript = parts.flatMap((p) => p.chunks);
  const failed = parts.filter((p) => p.status === 'failed');
  const processing = parts.filter((p) => p.status === 'processing');
  const shownTotal = state === 'idle' ? totalSec : totalSec + elapsed;
  const busy = state !== 'idle';

  return (
    <section aria-labelledby="recording-title" className={card}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="recording-title" className="font-display text-xl font-semibold">
          {t('title')}
        </h2>
        {state === 'recording' ? (
          <span className={chip.danger}>
            <span
              aria-hidden="true"
              className="mr-1.5 size-2 rounded-full bg-danger motion-safe:animate-pulse"
            />
            {t('recording')}
          </span>
        ) : state === 'paused' ? (
          <span className={chip.warning}>{t('paused')}</span>
        ) : null}
      </div>

      <p className="mt-2 text-sm text-text-secondary">{t('intro')}</p>

      <div className="on-dark mt-4 rounded-card bg-ink p-4 text-paper">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            className="font-mono text-4xl font-medium tracking-tight tabular-nums"
            aria-live="off"
            aria-label={t('total', { time: formatClock(shownTotal) })}
          >
            {formatClock(shownTotal)}
          </p>
          <div className="flex flex-wrap gap-2 [&>button]:whitespace-nowrap">
            {state === 'idle' && (
              <button type="button" className={btn.lime} onClick={() => void start()}>
                <Mic size={18} aria-hidden="true" />
                {totalSec > 0 ? t('continue') : t('start')}
              </button>
            )}
            {state === 'recording' && (
              <button type="button" className={btn.secondary} onClick={pause}>
                <Pause size={18} aria-hidden="true" />
                {t('pause')}
              </button>
            )}
            {state === 'paused' && (
              <button type="button" className={btn.secondary} onClick={resume}>
                <Play size={18} aria-hidden="true" />
                {t('resume')}
              </button>
            )}
            {busy && (
              <button type="button" className={btn.lime} onClick={stop}>
                <Square size={16} aria-hidden="true" />
                {t('stop')}
              </button>
            )}
          </div>
        </div>
        <canvas
          ref={canvasRef}
          width={480}
          height={48}
          role="img"
          aria-label={t('level')}
          className={`mt-3 h-12 w-full text-lime ${busy ? '' : 'hidden'}`}
        />
      </div>

      <div className="mt-4">
        <h3 className="font-mono text-[11px] font-medium tracking-wider text-ink-muted uppercase">
          {t('transcript')}
        </h3>
        <div
          className="mt-2 max-h-56 space-y-2 overflow-y-auto rounded-xl border border-hairline-strong bg-paper p-3 text-sm"
          aria-live="polite"
        >
          {transcript.length === 0 && pending.length === 0 && processing.length === 0 ? (
            <p className="text-text-secondary">{t('transcriptEmpty')}</p>
          ) : (
            transcript.map((c, i) => (
              <p key={`${c.ref}-${i}`}>
                <span className="mr-2 font-mono text-xs text-ink-muted tabular-nums">{c.ref}</span>
                {c.text}
              </p>
            ))
          )}
          {[
            ...pending,
            ...processing.map((p) => ({
              key: p.id,
              from: p.offsetSec,
              to: p.offsetSec + p.durationSec,
            })),
          ]
            .filter((p, i, all) => all.findIndex((x) => x.from === p.from) === i)
            .map((p) => (
              <p key={p.key} className="flex items-center gap-2 text-text-secondary">
                <Loader2
                  size={14}
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
                {t('transcribing', { from: formatClock(p.from), to: formatClock(p.to) })}
              </p>
            ))}
        </div>
      </div>

      {failed.map((p) => (
        <div
          key={p.id}
          role="alert"
          className="mt-3 flex items-center justify-between gap-2 text-sm text-danger"
        >
          <span>
            {t('partFailed', {
              from: formatClock(p.offsetSec),
              to: formatClock(p.offsetSec + p.durationSec),
            })}
          </span>
          {!p.audioDeleted && (
            <button
              type="button"
              className={`${btn.ghost} whitespace-nowrap`}
              disabled={retrying}
              onClick={() =>
                startRetry(async () => {
                  const r = await retryAudioPartAction(lessonId, p.id);
                  if (!r.ok) setError(errorText(r.error));
                })
              }
            >
              {t('retry')}
            </button>
          )}
        </div>
      ))}

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      {parts.some((p) => p.audioDeleted) && (
        <p className="mt-3 text-sm text-text-secondary">{t('audioDeleted')}</p>
      )}

      <p className="mt-4 flex items-start gap-2 text-xs text-text-secondary">
        <ShieldCheck size={16} aria-hidden="true" className="shrink-0" />
        {t('privacy')}
      </p>

      {parts.length > 0 && !busy && (
        <button
          type="button"
          className={`${btn.ghost} mt-2 text-danger hover:bg-danger-soft hover:text-danger`}
          disabled={locked || deleting || pending.length > 0}
          onClick={() => {
            if (!window.confirm(t('deleteConfirm'))) return;
            startDelete(async () => {
              const r = await deleteRecordingAction(lessonId);
              if (!r.ok) setError(t('uploadFailed'));
            });
          }}
        >
          <Trash2 size={16} aria-hidden="true" />
          {t('delete')}
        </button>
      )}
    </section>
  );
}

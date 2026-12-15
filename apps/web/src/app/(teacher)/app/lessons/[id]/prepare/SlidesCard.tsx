'use client';
import { FileText, Loader2, Upload } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useRef, useState, useTransition } from 'react';
import { createClient } from '@/lib/supabase/client';
import { btn, card, chip } from '@/components/ui';
import { processSlidesAction } from '../actions';

const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPT = {
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} as const;

type Slides = {
  fileName: string;
  sizeBytes: number;
  format: 'pdf' | 'pptx';
  slides: { ref: string; text: string }[];
};

const PREVIEW = 6;

export function SlidesCard({
  lessonId,
  locked,
  status,
  slides,
}: {
  lessonId: string;
  locked: boolean;
  status: 'none' | 'uploaded' | 'processing' | 'ready' | 'failed';
  slides: Slides | null;
}) {
  const t = useTranslations('teacher.prepare.slides');
  const format = useFormatter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const upload = (file: File) => {
    setError(null);
    const ext = file.name.toLowerCase().endsWith('.pdf')
      ? 'pdf'
      : file.name.toLowerCase().endsWith('.pptx')
        ? 'pptx'
        : null;
    if (!ext) return setError(t('wrongType'));
    if (file.size > MAX_BYTES) return setError(t('tooLarge'));

    start(async () => {
      const path = `${lessonId}/${crypto.randomUUID()}.${ext}`;
      // Direct browser → Storage upload (no 4.5 MB function body limit); RLS allows only the lesson's teacher.
      const { error: uploadError } = await createClient()
        .storage.from('slides')
        .upload(path, file, { contentType: ACCEPT[ext], upsert: false });
      if (uploadError) return setError(t('uploadFailed'));
      const result = await processSlidesAction(lessonId, path, file.name);
      if (!result.ok) {
        setError(
          result.error === 'tooLarge'
            ? t('tooLarge')
            : result.error === 'wrongType'
              ? t('wrongType')
              : t('uploadFailed'),
        );
      }
    });
  };

  const hasText = !!slides?.slides.some((s) => s.text.trim());
  const visible = slides ? (showAll ? slides.slides : slides.slides.slice(0, PREVIEW)) : [];

  return (
    <section aria-labelledby="slides-title" className={card}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="slides-title" className="font-display text-xl font-semibold">
          {t('title')}
        </h2>
        {pending ? (
          <span className={chip.neutral}>{t('processing')}</span>
        ) : status === 'ready' ? (
          <span className={chip.success}>{t('uploaded')}</span>
        ) : status === 'failed' ? (
          <span className={chip.danger}>{t('failed')}</span>
        ) : null}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={`.pdf,.pptx,${ACCEPT.pdf},${ACCEPT.pptx}`}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
          e.target.value = '';
        }}
      />

      {slides && !pending ? (
        <>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-lime font-mono text-[11px] font-medium tracking-wider text-ink uppercase">
              {slides.format}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{slides.fileName}</p>
              <p className="text-sm text-text-secondary">
                {t('count', { count: slides.slides.length })} ·{' '}
                {format.number(slides.sizeBytes / (1024 * 1024), { maximumFractionDigits: 1 })} MB
              </p>
            </div>
            <button
              type="button"
              className={btn.secondary}
              disabled={locked}
              onClick={() => inputRef.current?.click()}
            >
              {t('replace')}
            </button>
          </div>
          {!hasText && (
            <p
              role="alert"
              className="mt-4 rounded-card border border-amber/40 bg-amber-soft px-3 py-2 text-sm text-on-amber-soft"
            >
              {t('noText')}
            </p>
          )}
          <ol className="mt-4 grid grid-cols-2 gap-2">
            {visible.map((s) => (
              <li
                key={s.ref}
                className="min-h-24 overflow-hidden rounded-xl border border-hairline-strong bg-paper p-2.5 text-xs"
              >
                <span className="font-mono text-[10px] tracking-wider text-ink uppercase">
                  {t('slide', { ref: s.ref })}
                </span>
                <span className="mt-1 line-clamp-3 block text-text-secondary">{s.text || '—'}</span>
              </li>
            ))}
            {!showAll && slides.slides.length > PREVIEW && (
              <li>
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="flex h-full min-h-11 w-full items-center justify-center rounded-xl border border-dashed border-hairline-strong text-sm font-medium text-ink transition-colors hover:border-ink hover:bg-lime"
                >
                  {t('more', { count: slides.slides.length - PREVIEW })}
                </button>
              </li>
            )}
          </ol>
        </>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!locked) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files[0];
            if (file && !locked && !pending) upload(file);
          }}
          className={`mt-4 flex flex-col items-center gap-3 rounded-card border-[1.5px] border-dashed px-4 py-10 text-center transition-colors duration-200 ${
            dragging ? 'border-ink bg-lime/40' : 'border-hairline-strong bg-paper'
          }`}
        >
          {pending ? (
            <Loader2
              size={28}
              aria-hidden="true"
              className="animate-spin text-primary motion-reduce:animate-none"
            />
          ) : slides ? (
            <FileText size={28} aria-hidden="true" className="text-text-secondary" />
          ) : (
            <Upload size={28} aria-hidden="true" className="text-text-secondary" />
          )}
          <p className="font-display text-lg font-semibold">
            {pending ? t('processing') : t('drop')}
          </p>
          <p className="text-sm text-text-secondary">{t('hint')}</p>
          {!pending && (
            <button
              type="button"
              className={btn.secondary}
              disabled={locked}
              onClick={() => inputRef.current?.click()}
            >
              {t('browse')}
            </button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

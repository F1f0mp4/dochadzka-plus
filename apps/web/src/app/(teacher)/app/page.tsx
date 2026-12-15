import type { Metadata } from 'next';
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { requireTeacher } from '@/lib/auth';
import { listLessons, subjectAttendance } from '@/server/lessons';
import { LessonStatusChip } from '@/components/teacher/LessonStatusChip';
import { StartQuizButton } from '@/components/teacher/StartQuizButton';
import { ArrowRight } from 'lucide-react';
import { Meter, PageHeader } from '@/components/brand';
import { btn, card, cardInk, eyebrow } from '@/components/ui';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.today');
  return { title: t('title') };
}

const TZ = 'Europe/Bratislava';
const dayKey = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: TZ });

/** T2 "Dnes" — today's lessons with preparation status, and average attendance per subject. */
export default async function TodayPage() {
  const profile = await requireTeacher();
  const t = await getTranslations();
  const format = await getFormatter();

  const now = new Date();
  const [window, subjects] = await Promise.all([
    listLessons(profile.id, {
      from: new Date(now.getTime() - 36 * 3600_000),
      to: new Date(now.getTime() + 36 * 3600_000),
    }),
    subjectAttendance(profile.id),
  ]);
  const today = dayKey(now);
  const lessons = window.filter((l) => dayKey(new Date(l.starts_at)) === today);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        id="today-heading"
        kicker={format.dateTime(now, { dateStyle: 'full' })}
        title={t('teacher.today.greeting', { name: profile.full_name })}
        lead={t('teacher.today.lessonCount', { count: lessons.length })}
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <section aria-labelledby="today-heading">
          {lessons.length === 0 ? (
            <p className={`${card} text-ink-muted`}>{t('teacher.today.empty')}</p>
          ) : (
            <ol className="border-t border-ink">
              {lessons.map((l, i) => (
                <li
                  key={l.id}
                  className="group grid gap-4 border-b border-hairline-strong py-6 sm:grid-cols-[8.5rem_1fr] sm:gap-6"
                >
                  <div>
                    <p className={eyebrow}>{String(i + 1).padStart(2, '0')}</p>
                    <p className="mt-1 font-display text-3xl leading-none font-semibold tracking-[-0.04em] tabular-nums">
                      {format.dateTime(new Date(l.starts_at), { timeStyle: 'short' })}
                    </p>
                    <p className="mt-1 font-mono text-xs text-ink-muted tabular-nums">
                      – {format.dateTime(new Date(l.ends_at), { timeStyle: 'short' })}
                    </p>
                  </div>
                  <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-xl font-semibold">{l.subject?.name}</h2>
                        <LessonStatusChip status={l.status} />
                      </div>
                      <p className="mt-1 truncate text-sm text-ink-muted">{l.title}</p>
                      <p className="mt-2 font-mono text-[11px] tracking-wider text-ink-muted uppercase">
                        {t(`lessonType.${l.type}`)} · {l.room} · {l.group?.name}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link href={`/app/lessons/${l.id}/prepare`} className={btn.secondary}>
                        {t('teacher.today.prepare')}
                      </Link>
                      {l.status === 'live' ? (
                        <Link href={`/app/lessons/${l.id}/live`} className={btn.lime}>
                          <span aria-hidden className="l-live-dot size-2 rounded-full bg-ink" />
                          {t('teacher.today.live')}
                        </Link>
                      ) : l.status === 'quiz_done' ? (
                        <Link href={`/app/lessons/${l.id}/results`} className={btn.primary}>
                          {t('teacher.today.results')}
                          <ArrowRight
                            aria-hidden
                            className="size-4 transition-transform duration-300 group-hover:translate-x-0.5"
                          />
                        </Link>
                      ) : (
                        <StartQuizButton
                          lessonId={l.id}
                          label={t('teacher.today.start')}
                          disabled={l.status !== 'ready'}
                        />
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <aside aria-labelledby="avg-heading" className={`${cardInk} h-fit`}>
          <h2 id="avg-heading" className="font-display text-xl font-semibold">
            {t('teacher.today.avgAttendance')}
          </h2>
          <p className="mt-1 text-sm text-paper/65">{t('teacher.today.avgAttendanceHint')}</p>
          <ul className="mt-6 grid gap-5">
            {subjects.map((s) => (
              <li key={s.code}>
                <div className="mb-2 flex items-baseline justify-between gap-2 text-sm">
                  <span className="text-paper/85">{s.name}</span>
                  <span className="font-mono text-sm tabular-nums">
                    {s.percent === null ? t('teacher.today.noData') : `${s.percent} %`}
                  </span>
                </div>
                <Meter value={s.percent ?? 0} label={s.name} tone="lime" dark />
              </li>
            ))}
          </ul>
          <Link
            href="/app/lessons"
            className="group mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-paper underline decoration-paper/30 underline-offset-4 hover:decoration-lime"
          >
            {t('teacher.today.viewAll')}
            <ArrowRight
              aria-hidden
              className="size-4 transition-transform duration-300 group-hover:translate-x-0.5"
            />
          </Link>
        </aside>
      </div>
    </div>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import { requireTeacher } from '@/lib/auth';
import { listLessons, subjectAttendance } from '@/server/lessons';
import { LessonStatusChip } from '@/components/teacher/LessonStatusChip';
import { StartQuizButton } from '@/components/teacher/StartQuizButton';
import { btn, card } from '@/components/ui';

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
    <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[1fr_300px]">
      <section aria-labelledby="today-heading">
        <header className="mb-6">
          <p className="text-sm text-text-secondary">
            {format.dateTime(now, { dateStyle: 'full' })}
          </p>
          <h1 id="today-heading" className="text-3xl font-bold">
            {t('teacher.today.greeting', { name: profile.full_name })}
          </h1>
          <p className="mt-1 text-text-secondary">
            {t('teacher.today.lessonCount', { count: lessons.length })}
          </p>
        </header>

        {lessons.length === 0 ? (
          <p className={`${card} text-text-secondary`}>{t('teacher.today.empty')}</p>
        ) : (
          <ul className="space-y-3">
            {lessons.map((l) => (
              <li key={l.id} className={`${card} flex flex-col gap-4 sm:flex-row sm:items-center`}>
                <div className="w-32 shrink-0 font-heading text-lg font-semibold">
                  {format.dateTime(new Date(l.starts_at), { timeStyle: 'short' })}
                  <span className="text-text-secondary">
                    {' '}
                    – {format.dateTime(new Date(l.ends_at), { timeStyle: 'short' })}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{l.subject?.name}</p>
                  <p className="truncate text-sm text-text-secondary">
                    {t(`lessonType.${l.type}`)} · {l.title} · {l.room} · {l.group?.name}
                  </p>
                </div>
                <LessonStatusChip status={l.status} />
                <div className="flex gap-2">
                  <Link href={`/app/lessons/${l.id}/prepare`} className={btn.secondary}>
                    {t('teacher.today.prepare')}
                  </Link>
                  {l.status === 'live' ? (
                    <Link href={`/app/lessons/${l.id}/live`} className={btn.primary}>
                      {t('teacher.today.live')}
                    </Link>
                  ) : l.status === 'quiz_done' ? (
                    <Link href={`/app/lessons/${l.id}/results`} className={btn.primary}>
                      {t('teacher.today.results')}
                    </Link>
                  ) : (
                    <StartQuizButton
                      lessonId={l.id}
                      label={t('teacher.today.start')}
                      disabled={l.status !== 'ready'}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <aside aria-labelledby="avg-heading" className={`${card} h-fit`}>
        <h2 id="avg-heading" className="text-lg font-semibold">
          {t('teacher.today.avgAttendance')}
        </h2>
        <p className="mb-4 text-sm text-text-secondary">{t('teacher.today.avgAttendanceHint')}</p>
        <ul className="space-y-4">
          {subjects.map((s) => (
            <li key={s.code}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{s.name}</span>
                <span className="font-heading font-semibold">
                  {s.percent === null ? t('teacher.today.noData') : `${s.percent} %`}
                </span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-bg"
                role="progressbar"
                aria-label={s.name}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={s.percent ?? 0}
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${s.percent ?? 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
        <Link href="/app/lessons" className={`${btn.ghost} mt-4 -ml-3`}>
          {t('teacher.today.viewAll')}
        </Link>
      </aside>
    </div>
  );
}

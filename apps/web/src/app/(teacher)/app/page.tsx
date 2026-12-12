import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import type { LessonType } from '@dochadzka/shared';
import { requireTeacher } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { btn, card, chip } from '@/components/ui';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.today');
  return { title: t('title') };
}

type LessonRow = {
  id: string;
  title: string;
  type: LessonType;
  starts_at: string;
  ends_at: string;
  room: string;
  subjects: { name: string; code: string } | null;
  groups: { name: string } | null;
  questions: { approved: boolean }[];
  quiz_sessions: { status: string }[];
};

const TZ = 'Europe/Bratislava';
const dayKey = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: TZ });

/** T2 "Dnes" — Phase 1 shows today's lessons from the database; full dashboard comes in Phase 2. */
export default async function TodayPage() {
  const profile = await requireTeacher();
  const t = await getTranslations();
  const format = await getFormatter();
  const supabase = await createClient();

  const now = new Date();
  const from = new Date(now.getTime() - 36 * 3600_000).toISOString();
  const to = new Date(now.getTime() + 36 * 3600_000).toISOString();
  const { data, error } = await supabase
    .from('lessons')
    .select(
      'id, title, type, starts_at, ends_at, room, subjects(name, code), groups(name), questions(approved), quiz_sessions(status)',
    )
    .eq('teacher_id', profile.id)
    .gte('starts_at', from)
    .lte('starts_at', to)
    .order('starts_at')
    .returns<LessonRow[]>();

  const today = dayKey(now);
  const lessons = (data ?? []).filter((l) => dayKey(new Date(l.starts_at)) === today);

  const statusOf = (l: LessonRow) => {
    if (l.quiz_sessions.some((s) => s.status === 'finished' || s.status === 'confirmed'))
      return { label: t('teacher.today.quizDone'), cls: chip.success };
    if (l.questions.length > 0 && l.questions.every((q) => q.approved))
      return { label: t('teacher.today.ready'), cls: chip.primary };
    return { label: t('teacher.today.notReady'), cls: chip.neutral };
  };

  return (
    <div className="mx-auto max-w-4xl">
      <header className="mb-6">
        <p className="text-sm text-text-secondary">{format.dateTime(now, { dateStyle: 'full' })}</p>
        <h1 className="text-3xl font-bold">
          {t('teacher.today.greeting', { name: profile.full_name })}
        </h1>
        <p className="mt-1 text-text-secondary">
          {t('teacher.today.lessonCount', { count: lessons.length })}
        </p>
      </header>

      {error && (
        <p role="alert" className="rounded-button bg-danger-soft px-3 py-2 text-sm text-danger">
          {t('common.error')}
        </p>
      )}

      {lessons.length === 0 ? (
        <p className={`${card} text-text-secondary`}>{t('teacher.today.empty')}</p>
      ) : (
        <ul className="space-y-3">
          {lessons.map((l) => {
            const status = statusOf(l);
            return (
              <li key={l.id} className={`${card} flex flex-col gap-4 sm:flex-row sm:items-center`}>
                <div className="w-28 shrink-0 font-heading text-lg font-semibold">
                  {format.dateTime(new Date(l.starts_at), { timeStyle: 'short' })}
                  <span className="text-text-secondary">
                    {' '}
                    – {format.dateTime(new Date(l.ends_at), { timeStyle: 'short' })}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{l.subjects?.name}</p>
                  <p className="truncate text-sm text-text-secondary">
                    {t(`lessonType.${l.type}`)} · {l.title} · {l.room} · {l.groups?.name}
                  </p>
                </div>
                <span className={status.cls}>{status.label}</span>
                <div className="flex gap-2">
                  {/* Wired up in Phase 2 (T3 preparation) and Phase 3 (T5 live quiz). */}
                  <button
                    type="button"
                    className={btn.secondary}
                    disabled
                    title={t('teacher.comingSoon')}
                  >
                    {t('teacher.today.prepare')}
                  </button>
                  <button
                    type="button"
                    className={btn.primary}
                    disabled
                    title={t('teacher.comingSoon')}
                  >
                    {t('teacher.today.start')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

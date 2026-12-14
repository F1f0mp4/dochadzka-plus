import type { Metadata } from 'next';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { parseDay } from '@dochadzka/shared/overview';
import { requireTeacher } from '@/lib/auth';
import { btn, card, input } from '@/components/ui';
import { getAttendanceOverview } from '@/server/overview';
import { AttendanceMatrix } from './AttendanceMatrix';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('teacher.overview');
  return { title: t('title') };
}

const str = (v: string | string[] | undefined) => (typeof v === 'string' && v ? v : null);

/** T7 Dochádzka — students × lessons matrix per subject, filters, students under the minimum. */
export default async function AttendancePage({ searchParams }: PageProps<'/app/attendance'>) {
  const profile = await requireTeacher();
  const params = await searchParams;
  const t = await getTranslations('teacher.overview');
  const locale = await getLocale();

  const { subjects, subject, groups, filter, overview } = await getAttendanceOverview(profile.id, {
    subjectId: str(params.subject),
    filter: {
      groupId: str(params.group),
      from: parseDay(params.from),
      to: parseDay(params.to),
      belowOnly: params.below === '1',
    },
    locale,
  });

  const label = 'mb-1.5 block text-sm font-semibold';
  const filtered = filter.groupId || filter.from || filter.to || filter.belowOnly;

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <p className="mt-2 text-text-secondary">{t('subtitle')}</p>

      {!subject || !overview ? (
        <p className={`${card} mt-6 text-text-secondary`}>{t('noSubjects')}</p>
      ) : (
        <>
          <form
            method="get"
            aria-label={t('filters')}
            className={`${card} mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr] xl:items-end`}
          >
            <div>
              <label htmlFor="f-subject" className={label}>
                {t('subject')}
              </label>
              <select id="f-subject" name="subject" defaultValue={subject.id} className={input}>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="f-group" className={label}>
                {t('group')}
              </label>
              <select
                id="f-group"
                name="group"
                defaultValue={filter.groupId ?? ''}
                className={input}
              >
                <option value="">{t('allGroups')}</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="f-from" className={label}>
                {t('from')}
              </label>
              <input
                id="f-from"
                type="date"
                name="from"
                defaultValue={filter.from ?? ''}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="f-to" className={label}>
                {t('to')}
              </label>
              <input
                id="f-to"
                type="date"
                name="to"
                defaultValue={filter.to ?? ''}
                className={input}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 xl:col-span-4">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  name="below"
                  value="1"
                  defaultChecked={filter.belowOnly}
                  className="size-5 accent-primary"
                />
                {t('belowOnly')}
              </label>
              <div className="flex gap-2">
                {filtered && (
                  <Link href={`/app/attendance?subject=${subject.id}`} className={btn.ghost}>
                    {t('reset')}
                  </Link>
                )}
                <button type="submit" className={btn.primary}>
                  {t('apply')}
                </button>
              </div>
            </div>
          </form>

          <section aria-label={subject.name} className="mt-6 grid gap-4 md:grid-cols-3">
            <div className={card}>
              <p className="text-sm text-text-secondary">{t('students')}</p>
              <p className="mt-1 font-heading text-4xl font-bold">{overview.summary.students}</p>
              <p className="mt-1 text-sm text-text-secondary">
                {t('lessonCount', { count: overview.lessons.length })}
              </p>
            </div>
            <div className={card}>
              <p className="text-sm text-text-secondary">{t('belowCount')}</p>
              <p
                className={`mt-1 font-heading text-4xl font-bold ${overview.summary.below > 0 ? 'text-danger' : ''}`}
              >
                {overview.summary.below}
              </p>
              <p className="mt-1 text-sm text-text-secondary">
                {t('minimum', { pct: subject.minAttendancePct })}
              </p>
            </div>
            <div className={card}>
              <p className="text-sm text-text-secondary">{t('average')}</p>
              <p className="mt-1 font-heading text-4xl font-bold">
                {overview.summary.averagePercent === null
                  ? '–'
                  : `${overview.summary.averagePercent} %`}
              </p>
            </div>
          </section>

          <div className="mt-6">
            {overview.lessons.length === 0 ? (
              <p className={`${card} text-text-secondary`}>{t('noLessons')}</p>
            ) : overview.rows.length === 0 ? (
              <p className={`${card} text-text-secondary`}>{t('noStudents')}</p>
            ) : (
              <AttendanceMatrix
                subject={subject}
                overview={overview}
                groups={groups}
                showGroup={filter.groupId === null && groups.length > 1}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

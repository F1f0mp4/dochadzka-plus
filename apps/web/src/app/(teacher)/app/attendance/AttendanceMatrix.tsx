import { Check, Minus, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';
import type { AttendanceStatus } from '@dochadzka/shared';
import type { Overview, OverviewCell } from '@dochadzka/shared/overview';
import { chip } from '@/components/ui';
import type { OverviewGroup, OverviewLesson, OverviewSubject } from '@/server/overview';

const CELL: Record<AttendanceStatus, { icon: LucideIcon; className: string }> = {
  present: { icon: Check, className: 'bg-ink text-lime' },
  absent: { icon: X, className: 'border border-danger/40 bg-danger-soft text-danger' },
  excused: { icon: Minus, className: 'bg-amber-soft text-on-amber-soft' },
};

async function Cell({ status }: { status: OverviewCell }) {
  const ts = await getTranslations('status');
  const t = await getTranslations('teacher.overview');
  if (status === null) {
    return (
      <span className="text-text-secondary" title={t('notRecorded')}>
        <span aria-hidden>·</span>
        <span className="sr-only">{t('notRecorded')}</span>
      </span>
    );
  }
  const { icon: Icon, className } = CELL[status];
  return (
    <span
      title={ts(status)}
      className={`inline-flex size-7 items-center justify-center rounded-full ${className}`}
    >
      <Icon aria-hidden className="size-4" strokeWidth={2.5} />
      <span className="sr-only">{ts(status)}</span>
    </span>
  );
}

export async function AttendanceMatrix({
  subject,
  overview,
  groups,
  showGroup,
}: {
  subject: OverviewSubject;
  overview: Overview<OverviewLesson>;
  groups: OverviewGroup[];
  showGroup: boolean;
}) {
  const t = await getTranslations('teacher.overview');
  const ts = await getTranslations('status');
  const format = await getFormatter();
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const sticky = 'sticky left-0 z-10 bg-surface';

  return (
    <>
      <div className="overflow-x-auto rounded-card-lg border border-hairline-strong bg-surface">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{t('tableLabel', { subject: subject.name })}</caption>
          <thead>
            <tr className="border-b border-ink">
              <th
                scope="col"
                className={`${sticky} min-w-48 px-4 py-3 text-left font-mono text-[11px] font-medium tracking-wider text-ink-muted uppercase`}
              >
                {t('student')}
              </th>
              <th
                scope="col"
                className="min-w-40 border-r border-hairline px-4 py-3 text-left font-mono text-[11px] font-medium tracking-wider text-ink-muted uppercase"
              >
                {t('percent')}
              </th>
              {overview.lessons.map((l) => {
                const date = new Date(l.startsAt);
                return (
                  <th key={l.id} scope="col" className="px-1 py-3 text-center font-semibold">
                    <Link
                      href={`/app/lessons/${l.id}/results`}
                      aria-label={t('lessonLink', {
                        title: l.title,
                        date: format.dateTime(date, { dateStyle: 'medium' }),
                      })}
                      title={l.title}
                      className="inline-flex min-h-11 min-w-11 flex-col items-center justify-center rounded-xl px-1 font-mono text-[11px] text-ink-muted transition-colors hover:bg-lime hover:text-ink"
                    >
                      <span className="font-medium whitespace-nowrap text-ink tabular-nums">
                        {format.dateTime(date, { day: 'numeric', month: 'numeric' })}
                      </span>
                      {showGroup && <span>{groupName.get(l.groupId)}</span>}
                    </Link>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {overview.rows.map((r) => (
              <tr
                key={r.studentId}
                className="border-b border-hairline transition-colors last:border-0 hover:bg-paper"
              >
                <th scope="row" className={`${sticky} px-4 py-2.5 text-left font-medium`}>
                  {r.name}
                  {showGroup && (
                    <span className="block text-xs font-normal text-text-secondary">
                      {groupName.get(r.groupId)}
                    </span>
                  )}
                </th>
                <td className="border-r border-hairline px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`font-mono text-sm font-medium tabular-nums ${r.below ? 'text-danger' : ''}`}
                    >
                      {r.counted === 0 ? '–' : `${r.percent} %`}
                    </span>
                    {r.counted > 0 && (
                      <span className="text-xs text-text-secondary">
                        {t('counts', { present: r.present, counted: r.counted })}
                      </span>
                    )}
                    {r.below && <span className={chip.danger}>{t('below')}</span>}
                  </div>
                  {r.below && (
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {r.needed === null ? t('unreachable') : t('needed', { count: r.needed })}
                    </p>
                  )}
                </td>
                {r.cells.map((c, i) => (
                  <td key={overview.lessons[i]!.id} className="px-1 py-2.5 text-center">
                    <Cell status={c} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-text-secondary">
        <dt className="sr-only">{t('legend')}</dt>
        {(['present', 'absent', 'excused'] as const).map((s) => (
          <dd key={s} className="flex items-center gap-2">
            <Cell status={s} />
            <span aria-hidden>{ts(s)}</span>
          </dd>
        ))}
        <dd className="flex items-center gap-2">
          <Cell status={null} />
          <span aria-hidden>{t('notRecorded')}</span>
        </dd>
      </dl>
    </>
  );
}

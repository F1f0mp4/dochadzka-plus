'use client';
import { useTranslations } from 'next-intl';
import { useOptimistic, useState, useTransition } from 'react';
import { ATTENDANCE_STATUSES, type AttendanceStatus } from '@dochadzka/shared';
import { formatDuration } from '@dochadzka/shared/results';
import { card, chip } from '@/components/ui';
import type { ResultRow } from '@/server/quiz';
import { overrideAction } from '../quiz-actions';

const STATUS_CHIP: Record<AttendanceStatus, string> = {
  present: chip.success,
  absent: chip.danger,
  excused: chip.neutral,
};

export function ResultsTable({
  lessonId,
  rows,
  locked,
}: {
  lessonId: string;
  rows: ResultRow[];
  locked: boolean;
}) {
  const t = useTranslations('teacher.results');
  const ts = useTranslations('status');
  const [, start] = useTransition();
  const [failedName, setFailedName] = useState<string | null>(null);
  const [optimistic, setOptimistic] = useOptimistic(
    rows,
    (current, change: { userId: string; status: AttendanceStatus }) =>
      current.map((r) =>
        r.userId === change.userId
          ? { ...r, status: change.status, source: 'override' as const }
          : r,
      ),
  );

  return (
    <div className={`${card} overflow-x-auto p-0`}>
      <p
        role="alert"
        className={failedName ? 'px-5 pt-4 text-sm font-medium text-danger' : 'sr-only'}
      >
        {failedName ? t('overrideFailed', { name: failedName }) : ''}
      </p>
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="border-b border-border text-text-secondary">
          <tr>
            <th scope="col" className="px-5 py-3 font-medium">
              {t('rank')}
            </th>
            <th scope="col" className="px-5 py-3 font-medium">
              {t('student')}
            </th>
            <th scope="col" className="px-5 py-3 font-medium">
              {t('score')}
            </th>
            <th scope="col" className="px-5 py-3 font-medium">
              {t('time')}
            </th>
            <th scope="col" className="px-5 py-3 font-medium">
              {t('status')}
            </th>
            <th scope="col" className="px-5 py-3 font-medium">
              {t('change')}
            </th>
          </tr>
        </thead>
        <tbody>
          {optimistic.map((r) => (
            <tr key={r.userId} className="border-b border-border last:border-0">
              <td className="px-5 py-3 font-heading font-semibold">{r.rank ?? '—'}</td>
              <td className="px-5 py-3 font-medium">{r.fullName}</td>
              <td className="px-5 py-3">
                {r.joined ? (
                  <>
                    <span className="font-semibold">{r.scorePct} %</span>{' '}
                    <span className="text-text-secondary">
                      ({r.correct}/{r.total})
                    </span>
                  </>
                ) : (
                  <span className="text-text-secondary">{t('notJoined')}</span>
                )}
              </td>
              <td className="px-5 py-3 tabular-nums">
                {r.totalMs === null ? '—' : formatDuration(r.totalMs)}
              </td>
              <td className="px-5 py-3">
                {r.status && <span className={STATUS_CHIP[r.status]}>{ts(r.status)}</span>}
                {r.source === 'override' && (
                  <span className="ml-2 text-xs text-text-secondary">{t('overridden')}</span>
                )}
              </td>
              <td className="px-5 py-2">
                <select
                  aria-label={t('changeLabel', { name: r.fullName })}
                  className="min-h-11 rounded-button border border-input-border bg-surface px-2"
                  value={r.status ?? 'absent'}
                  disabled={locked}
                  onChange={(e) => {
                    const status = e.target.value as AttendanceStatus;
                    setFailedName(null);
                    start(async () => {
                      setOptimistic({ userId: r.userId, status });
                      const res = await overrideAction(lessonId, r.userId, status);
                      if (!res.ok) setFailedName(r.fullName);
                    });
                  }}
                >
                  {ATTENDANCE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {ts(s)}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

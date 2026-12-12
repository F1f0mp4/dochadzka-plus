import { getTranslations } from 'next-intl/server';
import type { LessonSummary } from '@/server/lessons';
import { chip } from '@/components/ui';

const CLS = {
  not_ready: chip.neutral,
  ready: chip.primary,
  live: chip.warning,
  quiz_done: chip.success,
} as const;
const KEY = { not_ready: 'notReady', ready: 'ready', live: 'live', quiz_done: 'quizDone' } as const;

export async function LessonStatusChip({ status }: { status: LessonSummary['status'] }) {
  const t = await getTranslations('teacher.today');
  return <span className={CLS[status]}>{t(KEY[status])}</span>;
}

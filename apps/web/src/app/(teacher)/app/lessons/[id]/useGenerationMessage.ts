'use client';
import { useTranslations } from 'next-intl';
import type { GenerateOutcome } from '@/server/questions';

/** Turns a generation result into a user-facing message (errors and partial results). */
export function useGenerationMessage() {
  const t = useTranslations();
  return (result: GenerateOutcome): string => {
    if (result.ok) {
      return result.created < result.requested
        ? t('teacher.ai.partial', { count: result.created, requested: result.requested })
        : '';
    }
    if (result.error === 'locked') return t('teacher.prepare.locked');
    if (result.error === 'not_found') return t('common.error');
    return t(`teacher.ai.${result.error}`);
  };
}

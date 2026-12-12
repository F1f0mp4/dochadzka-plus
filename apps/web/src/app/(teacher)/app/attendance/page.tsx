import { getTranslations } from 'next-intl/server';
import { card } from '@/components/ui';

export default async function Page() {
  const t = await getTranslations('teacher');
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-3xl font-bold">{t('nav.attendance')}</h1>
      <p className={`${card} text-text-secondary`}>{t('comingSoon')}</p>
    </div>
  );
}

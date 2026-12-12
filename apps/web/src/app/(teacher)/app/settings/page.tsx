import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { card } from '@/components/ui';

export default async function SettingsPage() {
  const t = await getTranslations();
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-3xl font-bold">{t('teacher.nav.settings')}</h1>
      <section className={`${card} flex items-center justify-between gap-4`}>
        <h2 className="text-base font-semibold">{t('common.language')}</h2>
        <LocaleSwitcher />
      </section>
    </div>
  );
}

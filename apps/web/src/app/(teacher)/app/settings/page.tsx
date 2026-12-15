import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/brand';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';

export default async function SettingsPage() {
  const t = await getTranslations();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader kicker={t('brand.name')} title={t('teacher.nav.settings')} />
      <section className="flex items-center justify-between gap-4 border-y border-hairline-strong py-6">
        <h2 className="font-display text-xl font-semibold">{t('common.language')}</h2>
        <LocaleSwitcher />
      </section>
    </div>
  );
}

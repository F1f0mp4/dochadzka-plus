import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { btn } from '@/components/ui';

/** Placeholder until the full landing page (Phase 6). */
export default async function HomePage() {
  const t = await getTranslations();
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-5 py-6 md:px-10">
      <header className="flex items-center justify-between">
        <span className="font-heading text-xl font-bold">{t('brand.name')}</span>
        <LocaleSwitcher />
      </header>
      <section className="flex flex-1 flex-col justify-center gap-6 py-16">
        <h1 className="max-w-3xl text-4xl font-bold md:text-6xl">{t('brand.tagline')}</h1>
        <div>
          <Link href="/login" className={btn.primary}>
            {t('auth.title')}
          </Link>
        </div>
      </section>
    </main>
  );
}

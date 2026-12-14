import {
  ArrowRight,
  Award,
  Building2,
  Check,
  ChevronDown,
  ClipboardList,
  FileText,
  Flame,
  GraduationCap,
  Lock,
  MessageCircleQuestion,
  Mic,
  Presentation,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trophy,
  UserX,
  VenetianMask,
  CircleCheck,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { HeroVisual } from '@/components/marketing/HeroVisual';
import { btn, card } from '@/components/ui';
import { PilotForm } from './PilotForm';

const PROBLEMS = [
  { key: 'paper', icon: ClipboardList },
  { key: 'proxy', icon: UserX },
  { key: 'feedback', icon: MessageCircleQuestion },
] as const;

const STEPS = [
  { key: 'upload', icon: FileText },
  { key: 'generate', icon: Sparkles },
  { key: 'answer', icon: Smartphone },
  { key: 'record', icon: CircleCheck },
] as const;

const AUDIENCES = [
  { key: 'teachers', icon: Presentation },
  { key: 'students', icon: GraduationCap },
  { key: 'faculty', icon: Building2 },
] as const;

const GAME = [
  { key: 'streak', icon: Flame },
  { key: 'top3', icon: Trophy },
  { key: 'badges', icon: Award },
] as const;

const PRIVACY = [
  { key: 'audio', icon: Mic },
  { key: 'nicknames', icon: VenetianMask },
  { key: 'access', icon: Lock },
  { key: 'cheat', icon: ShieldCheck },
] as const;

const FAQ = ['noPhone', 'late', 'wrongQuestion', 'whoSees'] as const;

const NAV = [
  { href: '#ako-to-funguje', key: 'how' },
  { href: '#vyhody', key: 'benefits' },
  { href: '#sukromie', key: 'privacy' },
  { href: '#cennik', key: 'pricing' },
  { href: '#otazky', key: 'faq' },
] as const;

function Section({
  id,
  title,
  subtitle,
  tone = 'plain',
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  tone?: 'plain' | 'surface' | 'night';
  children: ReactNode;
}) {
  const bg = tone === 'surface' ? 'bg-surface' : tone === 'night' ? 'bg-night text-white' : '';
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`scroll-mt-20 ${bg}`}>
      <div className="mx-auto max-w-6xl px-5 py-16 md:px-10 md:py-24">
        <h2 id={`${id}-title`} className="max-w-3xl text-3xl font-bold md:text-4xl">
          {title}
        </h2>
        {subtitle && (
          <p
            className={`mt-3 max-w-2xl text-lg ${tone === 'night' ? 'text-on-night' : 'text-text-secondary'}`}
          >
            {subtitle}
          </p>
        )}
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

const BADGE_TONES = {
  primary: 'bg-primary-soft text-primary',
  amber: 'bg-amber text-on-amber',
  danger: 'bg-danger-soft text-danger',
} as const;

function IconBadge({
  icon: Icon,
  tone = 'primary',
}: {
  icon: LucideIcon;
  tone?: keyof typeof BADGE_TONES;
}) {
  return (
    <span
      className={`flex size-11 shrink-0 items-center justify-center rounded-button ${BADGE_TONES[tone]}`}
    >
      <Icon aria-hidden className="size-5" />
    </span>
  );
}

export default async function HomePage() {
  const t = await getTranslations('landing');
  const brand = (await getTranslations('brand'))('name');

  return (
    <>
      <a
        href="#obsah"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-button focus:bg-surface focus:px-4 focus:py-2 focus:font-semibold"
      >
        {t('skip')}
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 md:px-10">
          <Link href="/" className="font-heading text-xl font-bold">
            {brand}
          </Link>
          <nav aria-label={t('nav.label')} className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {NAV.map((n) => (
                <li key={n.key}>
                  <a href={n.href} className={btn.ghost}>
                    {t(`nav.${n.key}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-2">
            <LocaleSwitcher />
            <Link href="/login" className={`${btn.secondary} whitespace-nowrap`}>
              {t('nav.signIn')}
            </Link>
          </div>
        </div>
      </header>

      <main id="obsah">
        {/* 1 · Hero */}
        <section aria-labelledby="hero-title" className="overflow-hidden">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-16 px-5 pt-14 pb-16 sm:pb-24 md:px-10 lg:grid-cols-2 lg:pt-20">
            <div>
              <p className="inline-flex rounded-full bg-amber-soft px-3 py-1 text-sm font-semibold text-on-amber-soft">
                {t('hero.eyebrow')}
              </p>
              <h1 id="hero-title" className="mt-5 text-4xl font-bold leading-tight md:text-6xl">
                {t('hero.title')}
              </h1>
              <p className="mt-5 max-w-xl text-lg text-text-secondary md:text-xl">
                {t('hero.subtitle')}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#kontakt" className={`${btn.primary} min-h-12 px-6 text-base`}>
                  {t('hero.cta')}
                  <ArrowRight aria-hidden className="size-4" />
                </a>
                <a href="#ako-to-funguje" className={`${btn.secondary} min-h-12 px-6 text-base`}>
                  {t('hero.secondary')}
                </a>
              </div>
              {/* The Expo web export served from public/student; not a Next route, so a plain link. */}
              <a
                href="/student"
                className="mt-5 inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline"
              >
                <Smartphone aria-hidden className="size-5" />
                {t('hero.studentApp')}
              </a>
              <p className="mt-1 max-w-xl text-sm text-text-secondary">
                {t('hero.studentAppHint')}
              </p>
            </div>
            <HeroVisual />
          </div>
        </section>

        {/* 2 · Problem */}
        <Section id="problem" title={t('problem.title')} tone="surface">
          <ul className="grid gap-5 md:grid-cols-3">
            {PROBLEMS.map(({ key, icon }) => (
              <li key={key} className="rounded-card-lg border border-border p-6">
                <IconBadge icon={icon} tone="danger" />
                <h3 className="mt-4 text-xl font-bold">{t(`problem.${key}.title`)}</h3>
                <p className="mt-2 text-text-secondary">{t(`problem.${key}.body`)}</p>
              </li>
            ))}
          </ul>
        </Section>

        {/* 3 · How it works */}
        <Section id="ako-to-funguje" title={t('how.title')} subtitle={t('how.subtitle')}>
          <ol className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {STEPS.map(({ key, icon }, i) => (
              <li key={key} className={card}>
                <div className="flex items-center justify-between">
                  <IconBadge icon={icon} />
                  <span className="text-sm font-semibold text-text-secondary">
                    {t('how.step', { n: i + 1 })}
                  </span>
                </div>
                <h3 className="mt-4 text-xl font-bold">{t(`how.${key}.title`)}</h3>
                <p className="mt-2 text-text-secondary">{t(`how.${key}.body`)}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* 4 · Teachers / students / faculty */}
        <Section id="vyhody" title={t('audiences.title')} tone="surface">
          <div className="grid gap-5 md:grid-cols-3">
            {AUDIENCES.map(({ key, icon }) => (
              <div key={key} className="rounded-card-lg border border-border p-6">
                <IconBadge icon={icon} />
                <h3 className="mt-4 text-xl font-bold">{t(`audiences.${key}.title`)}</h3>
                <ul className="mt-4 grid gap-3">
                  {(['a', 'b', 'c'] as const).map((p) => (
                    <li key={p} className="flex gap-2.5">
                      <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
                      <span>{t(`audiences.${key}.${p}`)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>

        {/* 5 · Gamification */}
        <Section
          id="gamifikacia"
          title={t('gamification.title')}
          subtitle={t('gamification.subtitle')}
          tone="night"
        >
          <ul className="grid gap-5 md:grid-cols-3">
            {GAME.map(({ key, icon }) => (
              <li key={key} className="rounded-card-lg bg-white/5 p-6 ring-1 ring-white/10">
                <IconBadge icon={icon} tone="amber" />
                <h3 className="mt-4 text-xl font-bold">{t(`gamification.${key}.title`)}</h3>
                <p className="mt-2 text-on-night">{t(`gamification.${key}.body`)}</p>
              </li>
            ))}
          </ul>
        </Section>

        {/* 6 · Privacy */}
        <Section id="sukromie" title={t('privacy.title')} subtitle={t('privacy.subtitle')}>
          <ul className="grid gap-5 md:grid-cols-2">
            {PRIVACY.map(({ key, icon }) => (
              <li key={key} className={`${card} flex gap-4`}>
                <IconBadge icon={icon} />
                <div>
                  <h3 className="text-lg font-bold">{t(`privacy.${key}.title`)}</h3>
                  <p className="mt-1 text-text-secondary">{t(`privacy.${key}.body`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        {/* 7 · Pricing (no invented prices) */}
        <Section id="cennik" title={t('pricing.title')} tone="surface">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col rounded-card-lg border-2 border-primary p-7">
              <h3 className="text-xl font-bold">{t('pricing.pilot.name')}</h3>
              <p className="mt-2 font-heading text-3xl font-bold text-primary">
                {t('pricing.pilot.price')}
              </p>
              <p className="mt-3 flex-1 text-text-secondary">{t('pricing.pilot.body')}</p>
              <a href="#kontakt" className={`${btn.primary} mt-6 self-start`}>
                {t('pricing.pilot.cta')}
              </a>
            </div>
            <div className="flex flex-col rounded-card-lg border border-border p-7">
              <h3 className="text-xl font-bold">{t('pricing.license.name')}</h3>
              <p className="mt-2 font-heading text-3xl font-bold">{t('pricing.license.price')}</p>
              <p className="mt-3 flex-1 text-text-secondary">{t('pricing.license.body')}</p>
              <a href="#kontakt" className={`${btn.secondary} mt-6 self-start`}>
                {t('pricing.license.cta')}
              </a>
            </div>
          </div>
        </Section>

        {/* 8 · FAQ */}
        <Section id="otazky" title={t('faq.title')}>
          <div className="grid max-w-3xl gap-3">
            {FAQ.map((key) => (
              <details key={key} className={`${card} group p-0`}>
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                  {t(`faq.${key}.q`)}
                  <ChevronDown
                    aria-hidden
                    className="size-5 shrink-0 text-text-secondary transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="px-5 pb-5 text-text-secondary">{t(`faq.${key}.a`)}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* 9 · Contact / pilot request */}
        <Section
          id="kontakt"
          title={t('contact.title')}
          subtitle={t('contact.subtitle')}
          tone="surface"
        >
          <div className="max-w-3xl">
            <PilotForm />
          </div>
        </Section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-text-secondary sm:flex-row sm:items-center sm:justify-between md:px-10">
          <p>
            <span className="font-heading font-bold text-text">{brand}</span> ·{' '}
            {t('footer.project')}
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <a href="/student" className="font-semibold text-primary hover:underline">
              {t('footer.studentApp')}
            </a>
            <Link href="/login" className="font-semibold text-primary hover:underline">
              {t('footer.app')}
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}

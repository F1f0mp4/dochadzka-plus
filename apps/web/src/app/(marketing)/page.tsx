import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Building2,
  CircleCheck,
  FileText,
  Flame,
  GraduationCap,
  Lock,
  Menu,
  Mic,
  Plus,
  Presentation,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trophy,
  VenetianMask,
} from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { CSSProperties, ReactNode } from 'react';
import { DemoAccounts } from '@/components/marketing/DemoAccounts';
import { HeroDemo } from '@/components/marketing/HeroDemo';
import { LandingLocaleToggle } from '@/components/marketing/LandingLocaleToggle';
import { ProblemBento } from '@/components/marketing/ProblemBento';
import { Reveal } from '@/components/marketing/Reveal';
import { Wordmark } from '@/components/brand';
import { demoEnabled } from '@/server/demo';
import { PilotForm } from './PilotForm';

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

const pill = {
  primary:
    'group inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-ink px-6 text-[15px] font-medium text-paper transition-[transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-black active:scale-[0.98]',
  secondary:
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-hairline-strong px-6 text-[15px] font-medium text-ink transition-[transform,border-color,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-ink hover:bg-surface active:scale-[0.98]',
};

const enter = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

function SectionHead({
  id,
  index,
  title,
  subtitle,
  dark = false,
}: {
  id: string;
  index: string;
  title: string;
  subtitle?: ReactNode;
  dark?: boolean;
}) {
  return (
    <Reveal className="grid gap-5 md:grid-cols-12 md:items-end">
      <div className="md:col-span-7">
        <p
          className={`flex items-center gap-3 font-mono text-xs uppercase tracking-wider ${dark ? 'text-paper/55' : 'text-ink-muted'}`}
        >
          <span>{index}</span>
          <span
            aria-hidden
            className={`h-px w-10 ${dark ? 'bg-paper/25' : 'bg-hairline-strong'}`}
          />
        </p>
        <h2
          id={`${id}-title`}
          className="mt-4 font-display text-[clamp(2rem,4.2vw,3.4rem)] leading-[1.02] font-semibold"
        >
          {title}
        </h2>
      </div>
      {subtitle && (
        <p
          className={`text-lg leading-relaxed md:col-span-5 md:pb-1.5 ${dark ? 'text-paper/70' : 'text-ink-muted'}`}
        >
          {subtitle}
        </p>
      )}
    </Reveal>
  );
}

export default async function HomePage() {
  const t = await getTranslations('landing');
  const brand = (await getTranslations('brand'))('name');

  return (
    <>
      <a
        href="#obsah"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:font-medium focus:text-paper"
      >
        {t('skip')}
      </a>

      {/* ─── Navbar ─── */}
      <header className="sticky top-0 z-50 border-b border-hairline bg-paper/80 backdrop-blur-md backdrop-saturate-150">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 md:px-10">
          <Link href="/" aria-label={brand} className="flex min-h-11 items-center">
            <Wordmark brand={brand} />
          </Link>
          <nav aria-label={t('nav.label')} className="hidden lg:block">
            <ul className="flex items-center gap-7">
              {NAV.map((n) => (
                <li key={n.key}>
                  <a
                    href={n.href}
                    className="relative py-2 text-sm text-ink-muted transition-colors hover:text-ink after:absolute after:inset-x-0 after:bottom-1 after:h-px after:origin-left after:scale-x-0 after:bg-ink after:transition-transform after:duration-300 hover:after:scale-x-100"
                  >
                    {t(`nav.${n.key}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-2">
            <LandingLocaleToggle />
            <Link
              href="/login"
              className="hidden min-h-11 items-center rounded-full bg-ink px-5 text-sm font-medium whitespace-nowrap text-paper transition-[transform,background-color] hover:bg-black active:scale-[0.98] sm:inline-flex"
            >
              {t('nav.signIn')}
            </Link>
            <details className="group relative lg:hidden">
              <summary
                aria-label={t('nav.menu')}
                className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full border border-hairline-strong [&::-webkit-details-marker]:hidden"
              >
                <Menu aria-hidden className="size-5" />
              </summary>
              <nav
                aria-label={t('nav.label')}
                className="absolute right-0 mt-2 w-60 rounded-2xl border border-hairline-strong bg-surface p-2 shadow-[0_24px_48px_-24px_rgb(17_18_22/0.4)]"
              >
                <ul className="grid">
                  {NAV.map((n) => (
                    <li key={n.key}>
                      <a
                        href={n.href}
                        className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-paper"
                      >
                        {t(`nav.${n.key}`)}
                      </a>
                    </li>
                  ))}
                  <li className="mt-1 border-t border-hairline pt-1 sm:hidden">
                    <Link
                      href="/login"
                      className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium hover:bg-paper"
                    >
                      {t('nav.signIn')}
                    </Link>
                  </li>
                </ul>
              </nav>
            </details>
          </div>
        </div>
      </header>

      <main id="obsah">
        {/* ─── 1 · Hero ─── */}
        <section aria-labelledby="hero-title" className="relative overflow-x-clip">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-14 px-5 pt-12 pb-20 md:px-10 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:pt-20 lg:pb-28">
            <div>
              <p
                className="l-enter inline-flex items-center gap-2 rounded-full border border-hairline-strong bg-surface py-1 pr-3.5 pl-2 text-sm"
                style={enter(0)}
              >
                <span
                  aria-hidden
                  className="ml-1 size-2 rounded-full bg-lime ring-4 ring-lime/35"
                />
                <span className="text-ink-muted">{t('hero.eyebrow')}</span>
              </p>
              <h1
                id="hero-title"
                className="l-enter mt-7 font-display text-[clamp(2.75rem,6.4vw,5.4rem)] leading-[0.94] font-semibold tracking-[-0.05em]"
                style={enter(80)}
              >
                {t.rich('hero.title', {
                  mark: (chunks) => <span className="l-mark">{chunks}</span>,
                })}
              </h1>
              <p
                className="l-enter mt-7 max-w-[36ch] text-lg leading-relaxed text-ink-muted md:text-xl"
                style={enter(160)}
              >
                {t('hero.subtitle')}
              </p>
              <div className="l-enter mt-9 flex flex-wrap gap-3" style={enter(240)}>
                <a href="#kontakt" className={pill.primary}>
                  {t('hero.cta')}
                  <ArrowRight
                    aria-hidden
                    className="size-4 transition-transform duration-300 group-hover:translate-x-0.5"
                  />
                </a>
                <a href="#ako-to-funguje" className={pill.secondary}>
                  {t('hero.secondary')}
                </a>
              </div>

              <ul
                className="l-enter mt-9 flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs uppercase tracking-wider text-ink-muted"
                style={enter(300)}
              >
                {(['specQuestions', 'specTime', 'specThreshold'] as const).map((k, i) => (
                  <li key={k} className="flex items-center gap-5">
                    {i > 0 && <span aria-hidden className="h-3 w-px bg-hairline-strong" />}
                    {t(`hero.${k}`)}
                  </li>
                ))}
              </ul>

              {/* Sandboxed demo accounts, or a link to the student app when demos are off */}
              {demoEnabled() ? (
                <div
                  className="l-enter mt-10 max-w-xl border-t border-hairline pt-5"
                  style={enter(360)}
                >
                  <DemoAccounts />
                </div>
              ) : (
                <div
                  className="l-enter mt-10 flex max-w-md items-start gap-3 border-t border-hairline pt-5"
                  style={enter(360)}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-hairline-strong bg-surface">
                    <Smartphone aria-hidden className="size-5" />
                  </span>
                  <div>
                    {/* The Expo web export served from public/student; not a Next route, so a plain link. */}
                    <a
                      href="/student"
                      className="group inline-flex min-h-6 items-center gap-1 font-medium underline decoration-hairline-strong underline-offset-4 transition-colors hover:decoration-ink"
                    >
                      {t('hero.studentApp')}
                      <ArrowUpRight
                        aria-hidden
                        className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      />
                    </a>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                      {t('hero.studentAppHint')}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="l-enter" style={enter(220)}>
              <HeroDemo />
            </div>
          </div>
        </section>

        {/* ─── 2 · Problem (bento) ─── */}
        <section
          id="problem"
          aria-labelledby="problem-title"
          className="scroll-mt-16 border-t border-hairline"
        >
          <div className="mx-auto max-w-7xl px-5 py-20 md:px-10 md:py-28">
            <SectionHead
              id="problem"
              index="01"
              title={t('problem.title')}
              subtitle={t('problem.subtitle')}
            />
            <div className="mt-12">
              <ProblemBento />
            </div>
          </div>
        </section>

        {/* ─── 3 · How it works ─── */}
        <section
          id="ako-to-funguje"
          aria-labelledby="ako-to-funguje-title"
          className="scroll-mt-16 border-t border-hairline bg-surface"
        >
          <div className="mx-auto max-w-7xl px-5 py-20 md:px-10 md:py-28">
            <SectionHead
              id="ako-to-funguje"
              index="02"
              title={t('how.title')}
              subtitle={t('how.subtitle')}
            />
            <ol className="mt-14 grid border-t border-ink md:grid-cols-2 xl:grid-cols-4">
              {STEPS.map(({ key, icon: Icon }, i) => (
                <Reveal
                  as="li"
                  key={key}
                  delay={i * 80}
                  className="group border-b border-hairline py-8 md:px-6 md:first:pl-0 md:odd:border-r xl:border-b-0 xl:border-r xl:last:border-r-0"
                >
                  <div className="flex items-start justify-between">
                    <span className="font-display text-6xl leading-none font-semibold tracking-[-0.05em] text-ink/15 tabular-nums transition-colors duration-500 group-hover:text-ink">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="flex size-10 items-center justify-center rounded-xl bg-paper transition-colors duration-300 group-hover:bg-lime">
                      <Icon aria-hidden className="size-5" />
                    </span>
                  </div>
                  <p className="mt-8 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                    {t('how.step', { n: i + 1 })}
                  </p>
                  <h3 className="mt-2 font-display text-xl font-semibold">
                    {t(`how.${key}.title`)}
                  </h3>
                  <p className="mt-2 leading-relaxed text-ink-muted">{t(`how.${key}.body`)}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* ─── 4 · Benefits ─── */}
        <section
          id="vyhody"
          aria-labelledby="vyhody-title"
          className="scroll-mt-16 border-t border-hairline"
        >
          <div className="mx-auto max-w-7xl px-5 py-20 md:px-10 md:py-28">
            <SectionHead id="vyhody" index="03" title={t('audiences.title')} />
            <div className="mt-12 grid gap-4 lg:grid-cols-3">
              {AUDIENCES.map(({ key, icon: Icon }, i) => (
                <Reveal
                  key={key}
                  delay={i * 90}
                  className={`flex flex-col rounded-[22px] border p-7 ${
                    i === 0 ? 'border-ink bg-ink text-paper' : 'border-hairline-strong bg-surface'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-2xl font-semibold">
                      {t(`audiences.${key}.title`)}
                    </h3>
                    <Icon
                      aria-hidden
                      className={`size-6 ${i === 0 ? 'text-lime' : 'text-ink-muted'}`}
                    />
                  </div>
                  <ul
                    className={`mt-8 grid divide-y ${i === 0 ? 'divide-paper/15' : 'divide-hairline'}`}
                  >
                    {(['a', 'b', 'c'] as const).map((p) => (
                      <li key={p} className="flex gap-3 py-3.5 first:pt-0 last:pb-0">
                        <span
                          aria-hidden
                          className={`mt-2 size-1.5 shrink-0 rounded-full ${i === 0 ? 'bg-lime' : 'bg-ink'}`}
                        />
                        <span className={`leading-relaxed ${i === 0 ? 'text-paper/85' : ''}`}>
                          {t(`audiences.${key}.${p}`)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ─── 5 · Gamification ─── */}
        <section
          id="gamifikacia"
          aria-labelledby="gamifikacia-title"
          className="l-grid-dark scroll-mt-16 bg-ink text-paper"
        >
          <div className="mx-auto max-w-7xl px-5 py-20 md:px-10 md:py-28">
            <SectionHead
              id="gamifikacia"
              index="04"
              dark
              title={t('gamification.title')}
              subtitle={t('gamification.subtitle')}
            />
            <ul className="mt-14 grid gap-px overflow-hidden rounded-[22px] bg-paper/10 md:grid-cols-3">
              {/* Streak: a run of filled days */}
              <Reveal as="li" className="bg-ink p-7">
                <div aria-hidden className="flex h-20 items-end gap-1.5">
                  {[1, 1, 1, 0.5, 1, 1, 1, 1].map((v, i) => (
                    <span
                      key={i}
                      className={`h-9 flex-1 rounded-md ${v === 1 ? 'bg-lime' : 'border border-dashed border-paper/40'}`}
                    />
                  ))}
                  <Flame className="ml-1 size-7 shrink-0 text-lime" />
                </div>
                <h3 className="mt-8 font-display text-xl font-semibold">
                  {t('gamification.streak.title')}
                </h3>
                <p className="mt-2 leading-relaxed text-paper/70">
                  {t('gamification.streak.body')}
                </p>
              </Reveal>
              {/* Top 3: a tiny podium */}
              <Reveal as="li" delay={90} className="bg-ink p-7">
                <div aria-hidden className="flex h-20 items-end justify-center gap-1.5">
                  {[
                    { h: 'h-12', n: 2 },
                    { h: 'h-20', n: 1 },
                    { h: 'h-8', n: 3 },
                  ].map((s) => (
                    <span
                      key={s.n}
                      className={`flex w-14 justify-center rounded-t-lg pt-1 font-display text-sm font-bold ${s.h} ${
                        s.n === 1 ? 'bg-lime text-ink' : 'bg-paper/15 text-paper'
                      }`}
                    >
                      {s.n}
                    </span>
                  ))}
                  <Trophy className="ml-2 size-7 shrink-0 self-start text-lime" />
                </div>
                <h3 className="mt-8 font-display text-xl font-semibold">
                  {t('gamification.top3.title')}
                </h3>
                <p className="mt-2 leading-relaxed text-paper/70">{t('gamification.top3.body')}</p>
              </Reveal>
              {/* Badges */}
              <Reveal as="li" delay={180} className="bg-ink p-7">
                <div aria-hidden className="flex h-20 items-center gap-2.5">
                  {[Award, Flame, Trophy, CircleCheck].map((B, i) => (
                    <span
                      key={i}
                      className={`flex size-12 items-center justify-center rounded-full border ${
                        i === 0 ? 'border-lime bg-lime text-ink' : 'border-paper/25 text-paper/70'
                      }`}
                    >
                      <B className="size-5" />
                    </span>
                  ))}
                </div>
                <h3 className="mt-8 font-display text-xl font-semibold">
                  {t('gamification.badges.title')}
                </h3>
                <p className="mt-2 leading-relaxed text-paper/70">
                  {t('gamification.badges.body')}
                </p>
              </Reveal>
            </ul>
          </div>
        </section>

        {/* ─── 6 · Privacy ─── */}
        <section id="sukromie" aria-labelledby="sukromie-title" className="scroll-mt-16">
          <div className="mx-auto max-w-7xl px-5 py-20 md:px-10 md:py-28">
            <SectionHead
              id="sukromie"
              index="05"
              title={t('privacy.title')}
              subtitle={t('privacy.subtitle')}
            />
            <ul className="mt-12 grid gap-px overflow-hidden rounded-[22px] border border-hairline-strong bg-hairline-strong md:grid-cols-2">
              {PRIVACY.map(({ key, icon: Icon }, i) => (
                <Reveal
                  as="li"
                  key={key}
                  delay={(i % 2) * 80}
                  className="group flex gap-5 bg-surface p-7 sm:p-8"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-hairline-strong transition-colors duration-300 group-hover:border-ink group-hover:bg-lime">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-xl font-semibold">
                      {t(`privacy.${key}.title`)}
                    </h3>
                    <p className="mt-2 leading-relaxed text-ink-muted">
                      {t(`privacy.${key}.body`)}
                    </p>
                  </div>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>

        {/* ─── 7 · Pricing (no invented prices) ─── */}
        <section
          id="cennik"
          aria-labelledby="cennik-title"
          className="scroll-mt-16 border-t border-hairline bg-surface"
        >
          <div className="mx-auto max-w-7xl px-5 py-20 md:px-10 md:py-28">
            <SectionHead id="cennik" index="06" title={t('pricing.title')} />
            <div className="mt-12 grid gap-4 md:grid-cols-2">
              <Reveal className="flex flex-col rounded-[22px] border-[1.5px] border-ink bg-paper p-8">
                <h3 className="self-start rounded-full bg-lime px-3 py-1 font-display text-lg font-semibold">
                  {t('pricing.pilot.name')}
                </h3>
                <p className="mt-6 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-semibold tracking-[-0.04em]">
                  {t('pricing.pilot.price')}
                </p>
                <p className="mt-4 flex-1 leading-relaxed text-ink-muted">
                  {t('pricing.pilot.body')}
                </p>
                <a href="#kontakt" className={`${pill.primary} mt-8 self-start`}>
                  {t('pricing.pilot.cta')}
                  <ArrowRight
                    aria-hidden
                    className="size-4 transition-transform duration-300 group-hover:translate-x-0.5"
                  />
                </a>
              </Reveal>
              <Reveal
                delay={90}
                className="flex flex-col rounded-[22px] border border-hairline-strong bg-paper p-8"
              >
                <h3 className="self-start py-1 font-display text-lg font-semibold">
                  {t('pricing.license.name')}
                </h3>
                <p className="mt-6 font-mono text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight tracking-tight">
                  {t('pricing.license.price')}
                </p>
                <p className="mt-4 flex-1 leading-relaxed text-ink-muted">
                  {t('pricing.license.body')}
                </p>
                <a href="#kontakt" className={`${pill.secondary} mt-8 self-start`}>
                  {t('pricing.license.cta')}
                </a>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ─── 8 · FAQ ─── */}
        <section
          id="otazky"
          aria-labelledby="otazky-title"
          className="scroll-mt-16 border-t border-hairline"
        >
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-20 md:px-10 md:py-28 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <SectionHead id="otazky" index="07" title={t('faq.title')} />
            </div>
            <Reveal className="border-t border-ink lg:col-span-7">
              {FAQ.map((key) => (
                <details key={key} className="group border-b border-hairline-strong">
                  <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-5 font-display text-lg font-semibold tracking-[-0.02em] [&::-webkit-details-marker]:hidden">
                    {t(`faq.${key}.q`)}
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-hairline-strong transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-open:rotate-45 group-open:bg-lime">
                      <Plus aria-hidden className="size-4" />
                    </span>
                  </summary>
                  <p className="max-w-2xl pb-6 leading-relaxed text-ink-muted">
                    {t(`faq.${key}.a`)}
                  </p>
                </details>
              ))}
            </Reveal>
          </div>
        </section>

        {/* ─── 9 · Contact / pilot request ─── */}
        <section
          id="kontakt"
          aria-labelledby="kontakt-title"
          className="scroll-mt-16 border-t border-hairline bg-paper-deep"
        >
          <div className="mx-auto grid max-w-7xl gap-12 px-5 py-20 md:px-10 md:py-28 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <SectionHead id="kontakt" index="08" title={t('contact.title')} />
              <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-muted">
                {t('contact.subtitle')}
              </p>
            </div>
            <Reveal className="rounded-[22px] border border-hairline-strong bg-surface p-6 sm:p-8 lg:col-span-7">
              <PilotForm />
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="bg-ink text-paper">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-12 md:px-10">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <Wordmark brand={brand} />
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <a
                href="/student"
                className="inline-flex min-h-11 items-center gap-1 text-paper/80 hover:text-paper"
              >
                {t('footer.studentApp')}
                <ArrowUpRight aria-hidden className="size-4" />
              </a>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center gap-1 text-paper/80 hover:text-paper"
              >
                {t('footer.app')}
                <ArrowUpRight aria-hidden className="size-4" />
              </Link>
            </div>
          </div>
          <p className="border-t border-paper/15 pt-6 font-mono text-xs text-paper/55">
            {t('footer.project')}
          </p>
        </div>
      </footer>
    </>
  );
}

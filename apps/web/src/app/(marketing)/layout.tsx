import { Bricolage_Grotesque, Geist, Geist_Mono } from 'next/font/google';

// Landing-only type: an expressive display grotesk, a neutral body face, and a mono for numbers.
const display = Bricolage_Grotesque({
  variable: '--font-bricolage',
  subsets: ['latin', 'latin-ext'],
  axes: ['opsz'],
});
const body = Geist({ variable: '--font-geist', subsets: ['latin', 'latin-ext'] });
const mono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin', 'latin-ext'] });

export default function MarketingLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className={`landing ${display.variable} ${body.variable} ${mono.variable}`}>
      {children}
    </div>
  );
}

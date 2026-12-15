/**
 * Dochádzka+ design tokens — single source of truth (CLAUDE.md §7).
 * Web consumes them via `@dochadzka/ui/theme.css` (Tailwind v4 @theme),
 * mobile imports the objects below directly.
 * A unit test keeps theme.css in sync with these values.
 */

export const colors = {
  // Warm paper and deep ink: the editorial look of the landing page, used everywhere.
  bg: '#F7F6F2',
  surface: '#FDFCF9',
  border: '#E4E3DD',
  inputBorder: '#CFCEC9',
  track: '#E9E7E0',

  text: '#111216',
  textSecondary: '#56575E',

  primary: '#111216',
  primaryHover: '#000000',
  primarySoft: '#EFEDE6',
  onPrimary: '#F7F6F2',

  // Dark surfaces (projector, quiz screen, ink panels).
  night: '#111216',
  nightRaised: '#1D1E24',
  onNight: '#C9C8C1',

  // The one accent: acid lime. Always with ink text on top.
  lime: '#D4FF3A',
  limeDeep: '#B8E61A',
  onLime: '#111216',
  signal: '#FF5A1F',

  amber: '#FBBF24',
  onAmber: '#111216',
  amberSoft: '#FFF4DB',
  onAmberSoft: '#8A4B00',

  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningBright: '#F59E0B',
  danger: '#B42318',
  dangerSoft: '#FEE4E2',

  answerA: '#F97316',
  answerB: '#2563EB',
  answerC: '#0D9488',
  answerD: '#9333EA',
} as const;

export type ColorToken = keyof typeof colors;

/** Answer button colours in option order (A, B, C, D). */
export const answerColors = [
  colors.answerA,
  colors.answerB,
  colors.answerC,
  colors.answerD,
] as const;

/**
 * Text colour on each answer button. Orange is too light for white text (2.8:1), so it takes the
 * night colour; the others use white at ≥ 19 px bold (WCAG AA large text). Checked in tokens.test.ts.
 */
export const onAnswerColors = [colors.night, '#FFFFFF', '#FFFFFF', '#FFFFFF'] as const;

/** WCAG 2 contrast ratio of two #RRGGBB colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

export const fonts = {
  body: 'Geist',
  heading: 'Bricolage Grotesque',
  mono: 'Geist Mono',
} as const;

/** 4 px base grid. `space(4)` = 16. */
export const space = (steps: number): number => steps * 4;

export const spacing = {
  screenMobile: 20,
  screenWebMin: 32,
  screenWebMax: 40,
} as const;

export const radii = {
  button: 14,
  buttonLg: 16,
  card: 18,
  cardLg: 22,
  pill: 999,
} as const;

export const sizes = {
  touchMin: 44,
  buttonMobilePrimary: 56,
} as const;

export const fontSizes = {
  xs: 12,
  sm: 13,
  base: 15,
  md: 16,
  lg: 18,
  xl: 22,
  '2xl': 28,
  '3xl': 36,
  display: 56,
} as const;

/** Attendance status → chip colours. */
export const statusColors = {
  present: { fg: colors.success, bg: colors.successSoft },
  absent: { fg: colors.danger, bg: colors.dangerSoft },
  excused: { fg: colors.onAmberSoft, bg: colors.amberSoft },
} as const;

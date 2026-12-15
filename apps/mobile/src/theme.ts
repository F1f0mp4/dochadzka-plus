import { colors, fontSizes, radii, sizes, spacing } from '@dochadzka/ui';
import { StyleSheet } from 'react-native';

export { colors, fontSizes, radii, sizes, spacing };

/**
 * Font family names as registered by useFonts() in app/_layout.tsx. Same type system as the web:
 * Bricolage Grotesque for display, Geist for body, Geist Mono for numbers and labels.
 */
export const fontFamily = {
  body: 'Geist_400Regular',
  bodyMedium: 'Geist_500Medium',
  bodySemibold: 'Geist_600SemiBold',
  bodyBold: 'Geist_700Bold',
  heading: 'BricolageGrotesque_600SemiBold',
  headingMedium: 'BricolageGrotesque_500Medium',
  headingBold: 'BricolageGrotesque_700Bold',
  mono: 'GeistMono_400Regular',
  monoMedium: 'GeistMono_500Medium',
} as const;

/** Translucent ink lines (hairlines), as on the landing page. */
export const hairline = 'rgba(17,18,22,0.10)';
export const hairlineStrong = 'rgba(17,18,22,0.18)';
export const onDark = {
  muted: 'rgba(247,246,242,0.65)',
  faint: 'rgba(247,246,242,0.45)',
  line: 'rgba(247,246,242,0.15)',
} as const;

export const type = StyleSheet.create({
  h1: {
    fontFamily: fontFamily.heading,
    fontSize: fontSizes['3xl'],
    lineHeight: 38,
    letterSpacing: -1.2,
    color: colors.text,
  },
  h2: {
    fontFamily: fontFamily.heading,
    fontSize: fontSizes.xl,
    letterSpacing: -0.5,
    color: colors.text,
  },
  body: { fontFamily: fontFamily.body, fontSize: fontSizes.base, color: colors.text },
  bodyStrong: { fontFamily: fontFamily.bodyMedium, fontSize: fontSizes.base, color: colors.text },
  secondary: { fontFamily: fontFamily.body, fontSize: fontSizes.sm, color: colors.textSecondary },
  label: { fontFamily: fontFamily.bodyMedium, fontSize: fontSizes.sm, color: colors.text },
  /** Mono uppercase eyebrow: "DNES · 3 HODINY". */
  eyebrow: {
    fontFamily: fontFamily.monoMedium,
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  },
  /** Big numbers. */
  stat: {
    fontFamily: fontFamily.heading,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1.6,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  mono: {
    fontFamily: fontFamily.mono,
    fontSize: fontSizes.sm,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});

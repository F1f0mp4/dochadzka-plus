import { colors, fontSizes, radii, sizes, spacing } from '@dochadzka/ui';
import { StyleSheet } from 'react-native';

export { colors, fontSizes, radii, sizes, spacing };

/** Font family names as registered by useFonts() in app/_layout.tsx. */
export const fontFamily = {
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  heading: 'SpaceGrotesk_700Bold',
  headingMedium: 'SpaceGrotesk_500Medium',
} as const;

export const type = StyleSheet.create({
  h1: { fontFamily: fontFamily.heading, fontSize: fontSizes['2xl'], color: colors.text },
  h2: { fontFamily: fontFamily.heading, fontSize: fontSizes.xl, color: colors.text },
  body: { fontFamily: fontFamily.body, fontSize: fontSizes.base, color: colors.text },
  bodyStrong: { fontFamily: fontFamily.bodySemibold, fontSize: fontSizes.base, color: colors.text },
  secondary: { fontFamily: fontFamily.body, fontSize: fontSizes.sm, color: colors.textSecondary },
  label: { fontFamily: fontFamily.bodySemibold, fontSize: fontSizes.sm, color: colors.text },
});

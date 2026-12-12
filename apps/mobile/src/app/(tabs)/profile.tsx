import { LOCALES } from '@dochadzka/shared/i18n';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button, Card, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useLocaleSetting } from '@/lib/i18n';
import { colors, fontFamily, radii, sizes, type } from '@/theme';

/** S8 Profil — Phase 1: identity, language and logout. Points, badges and settings come in Phase 4. */
export default function ProfileScreen() {
  const t = useTranslations();
  const { profile, signOut } = useAuth();
  const { locale, setLocale } = useLocaleSetting();

  return (
    <Screen>
      <Text style={[type.h1, { marginTop: 12 }]} accessibilityRole="header">
        {profile?.full_name}
      </Text>
      <Card>
        <Row label={t('student.profile.nickname')} value={profile?.nickname ?? '—'} />
        <Row label={t('student.profile.email')} value={profile?.email ?? ''} />
      </Card>
      <Card>
        <Text style={type.label}>{t('common.language')}</Text>
        <View style={styles.segment} accessibilityRole="radiogroup">
          {LOCALES.map((l) => (
            <Pressable
              key={l}
              accessibilityRole="radio"
              accessibilityState={{ checked: locale === l }}
              onPress={() => setLocale(l)}
              style={[styles.segmentItem, locale === l && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, locale === l && { color: colors.onPrimary }]}>
                {t(`common.languages.${l}`)}
              </Text>
            </Pressable>
          ))}
        </View>
      </Card>
      <Button label={t('common.logout')} variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={type.secondary}>{label}</Text>
      <Text style={type.bodyStrong}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', gap: 8 },
  segmentItem: {
    flex: 1,
    minHeight: sizes.touchMin,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  segmentText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: colors.text },
});

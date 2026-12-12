import { Flame } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFormatter, useNow, useTranslations } from 'use-intl';
import { Card, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { colors, fontFamily, radii, type } from '@/theme';

/** S2 Domov — Phase 1 shell: greeting + streak. Next lesson / live quiz banner arrive in Phases 3–4. */
export default function HomeScreen() {
  const t = useTranslations('student.home');
  const format = useFormatter();
  const now = useNow();
  const { profile } = useAuth();
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    if (!profile) return;
    supabase
      .from('gamification')
      .select('streak_current')
      .eq('user_id', profile.id)
      .maybeSingle()
      .then(({ data }) => setStreak(data?.streak_current ?? 0));
  }, [profile]);

  const firstName = profile?.full_name.split(' ')[0] ?? '';

  return (
    <Screen>
      <View style={styles.header}>
        <View style={{ gap: 2, flexShrink: 1 }}>
          <Text style={type.secondary}>
            {format.dateTime(now, { weekday: 'long', day: 'numeric', month: 'long' })}
          </Text>
          <Text style={type.h1} accessibilityRole="header">
            {t('greeting', { name: firstName })}
          </Text>
        </View>
        <View style={styles.streak} accessible accessibilityLabel={t('streak', { count: streak })}>
          <Flame size={16} color={colors.onAmberSoft} />
          <Text style={styles.streakText}>{t('streak', { count: streak })}</Text>
        </View>
      </View>
      <Card>
        <Text style={type.secondary}>{t('nextLesson')}</Text>
        <Text style={type.body}>{t('noLessons')}</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.amberSoft,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
  },
  streakText: { fontFamily: fontFamily.bodySemibold, fontSize: 14, color: colors.onAmberSoft },
});

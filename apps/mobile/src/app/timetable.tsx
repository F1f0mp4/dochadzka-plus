import { addDays, dayKey, sameDay, startOfWeek } from '@dochadzka/shared/student';
import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFormatter, useTranslations } from 'use-intl';
import { loadLessons, type TimetableLesson } from '@/lib/student';
import { colors, fontFamily, hairlineStrong, onDark, radii, sizes, spacing, type } from '@/theme';

/** S7 Rozvrh — week view of all lessons, Monday to Sunday. */
export default function TimetableScreen() {
  const t = useTranslations('student.timetable');
  const tl = useTranslations('lessonType');
  const format = useFormatter();
  const router = useRouter();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [lessons, setLessons] = useState<TimetableLesson[] | null>(null);

  useEffect(() => {
    let alive = true;
    loadLessons(weekStart, addDays(weekStart, 7))
      .then((l) => alive && setLessons(l))
      .catch(() => alive && setLessons([]));
    return () => {
      alive = false;
    };
  }, [weekStart]);

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );
  const byDay = useMemo(() => {
    const map = new Map<string, TimetableLesson[]>();
    for (const l of lessons ?? []) {
      const k = dayKey(l.startsAt);
      map.set(k, [...(map.get(k) ?? []), l]);
    }
    return map;
  }, [lessons]);
  const today = new Date();
  const go = (delta: number) => {
    setLessons(null);
    setWeekStart((w) => addDays(w, delta * 7));
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          onPress={() => router.back()}
          style={styles.iconButton}
        >
          <ChevronLeft color={colors.text} size={26} />
        </Pressable>
        <Text style={type.h1} accessibilityRole="header">
          {t('title')}
        </Text>
      </View>
      <View style={styles.weekNav}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('previous')}
          onPress={() => go(-1)}
          style={styles.iconButton}
        >
          <ChevronLeft color={colors.text} size={22} />
        </Pressable>
        <Text style={type.bodyStrong} accessibilityLiveRegion="polite">
          {t('week', {
            from: format.dateTime(weekStart, { day: 'numeric', month: 'numeric' }),
            to: format.dateTime(addDays(weekStart, 6), { day: 'numeric', month: 'numeric' }),
          })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('next')}
          onPress={() => go(1)}
          style={styles.iconButton}
        >
          <ChevronRight color={colors.text} size={22} />
        </Pressable>
      </View>
      {lessons === null ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          {days.map((d) => {
            const items = byDay.get(dayKey(d)) ?? [];
            const isToday = sameDay(d, today);
            return (
              <View key={dayKey(d)} style={{ gap: 8 }}>
                <Text
                  style={[styles.dayTitle, isToday && { color: colors.text }]}
                  accessibilityRole="header"
                >
                  {format.dateTime(d, { weekday: 'long', day: 'numeric', month: 'numeric' })}
                  {isToday ? ` · ${t('today')}` : ''}
                </Text>
                {items.length === 0 ? (
                  <Text style={type.secondary}>{t('empty')}</Text>
                ) : (
                  items.map((l) => (
                    <View key={l.id} style={[styles.lesson, isToday && styles.lessonToday]}>
                      <View style={styles.time}>
                        <Text style={[styles.timeText, isToday && { color: colors.lime }]}>
                          {format.dateTime(new Date(l.startsAt), { timeStyle: 'short' })}
                        </Text>
                        <Text style={[type.mono, isToday && { color: onDark.faint }]}>
                          {format.dateTime(new Date(l.endsAt), { timeStyle: 'short' })}
                        </Text>
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text
                          style={[
                            type.h2,
                            { fontSize: 18 },
                            isToday && { color: colors.onPrimary },
                          ]}
                        >
                          {l.subject.name}
                        </Text>
                        <Text style={[type.secondary, isToday && { color: onDark.muted }]}>
                          {tl(l.type)} · {l.room}
                          {l.teacher ? ` · ${l.teacher}` : ''}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingTop: 8 },
  iconButton: {
    minWidth: sizes.touchMin,
    minHeight: sizes.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: spacing.screenMobile,
    marginTop: 8,
    borderWidth: 1,
    borderColor: hairlineStrong,
    borderRadius: radii.pill,
    paddingHorizontal: 4,
  },
  body: { padding: spacing.screenMobile, gap: 22 },
  dayTitle: {
    fontFamily: fontFamily.monoMedium,
    fontSize: 11,
    letterSpacing: 0.9,
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  lesson: {
    flexDirection: 'row',
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: hairlineStrong,
    padding: 14,
  },
  lessonToday: { backgroundColor: colors.night, borderColor: colors.night },
  time: { width: 52, gap: 2 },
  timeText: { fontFamily: fontFamily.monoMedium, fontSize: 15, color: colors.text },
});

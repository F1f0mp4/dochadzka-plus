import {
  addDays,
  minutesUntil,
  sameDay,
  semesterStats,
  subjectStats,
  type SubjectStats,
} from '@dochadzka/shared/student';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { CalendarDays, ChevronRight, Flame, Radio } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFormatter, useNow, useTranslations } from 'use-intl';
import { Ring } from '@/components/Ring';
import { Card } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { scheduleLessonReminders } from '@/lib/notifications';
import { findLiveSession, type LiveSession } from '@/lib/quiz';
import {
  loadAttendance,
  loadGamification,
  loadLessons,
  loadSubjects,
  type TimetableLesson,
} from '@/lib/student';
import { colors, fontFamily, radii, sizes, spacing, type } from '@/theme';

type HomeData = {
  live: LiveSession | null;
  upcoming: TimetableLesson[];
  stats: SubjectStats[];
  semester: { present: number; counted: number; percent: number };
  points: number;
  streak: number;
};

/** S2 Domov — greeting + streak, live quiz banner, next lesson, rest of today, semester ring. */
export default function HomeScreen() {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  const router = useRouter();
  const { profile } = useAuth();
  const [data, setData] = useState<HomeData | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const [live, lessons, subjects, attendance, gamification] = await Promise.all([
      findLiveSession(),
      loadLessons(from, addDays(from, 8)),
      loadSubjects(),
      loadAttendance(profile.id),
      loadGamification(profile.id),
    ]);
    setData({
      live,
      upcoming: lessons.filter((l) => new Date(l.endsAt).getTime() > Date.now()),
      stats: subjectStats(attendance, subjects),
      semester: semesterStats(attendance),
      points: gamification.points,
      streak: gamification.streak,
    });
    void scheduleLessonReminders(lessons, profile.notifications_enabled, (l) => ({
      title: t('push.reminder.title', { subject: l.subject.name }),
      body: t('push.reminder.body', { type: t(`lessonType.${l.type}`), room: l.room }),
    })).catch(() => undefined);
  }, [profile, t]);

  useFocusEffect(
    useCallback(() => {
      void load().catch(() => undefined);
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load().catch(() => undefined);
    setRefreshing(false);
  };

  const firstName = profile?.full_name.split(' ')[0] ?? '';
  const next = data?.upcoming[0];
  const restOfToday =
    data?.upcoming.slice(1).filter((l) => sameDay(new Date(l.startsAt), now)) ?? [];
  const pctFor = (subjectId: string) => data?.stats.find((s) => s.id === subjectId)?.percent;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.header}>
          <View style={{ gap: 2, flexShrink: 1 }}>
            <Text style={type.secondary}>
              {format.dateTime(now, { weekday: 'long', day: 'numeric', month: 'long' })}
            </Text>
            <Text style={type.h1} accessibilityRole="header">
              {t('student.home.greeting', { name: firstName })}
            </Text>
          </View>
          <View
            style={styles.streak}
            accessible
            accessibilityLabel={t('student.home.streak', { count: data?.streak ?? 0 })}
          >
            <Flame size={16} color={colors.onAmberSoft} />
            <Text style={styles.streakText}>
              {t('student.home.streak', { count: data?.streak ?? 0 })}
            </Text>
          </View>
        </View>

        {data?.live && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/quiz')}
            style={({ pressed }) => [styles.liveBanner, pressed && { opacity: 0.9 }]}
          >
            <Radio color={colors.onAmber} size={24} />
            <View style={{ flex: 1 }}>
              <Text style={styles.liveTitle}>{t('student.home.quizLive')}</Text>
              <Text style={styles.liveDetail}>
                {t('student.home.quizLiveDetail', { subject: data.live.subject ?? '' })}
              </Text>
            </View>
            <ChevronRight color={colors.onAmber} size={22} />
          </Pressable>
        )}

        <Card>
          <View style={styles.rowBetween}>
            <Text style={type.secondary}>{t('student.home.nextLesson')}</Text>
            {next && <Countdown lesson={next} now={now} />}
          </View>
          {next ? (
            <>
              <View style={{ gap: 2 }}>
                <Text style={type.h2}>{next.subject.name}</Text>
                <Text style={type.secondary}>
                  {next.teacher
                    ? t('student.home.lessonMeta', {
                        type: t(`lessonType.${next.type}`),
                        teacher: next.teacher,
                      })
                    : t(`lessonType.${next.type}`)}
                </Text>
              </View>
              <View style={styles.facts}>
                <Fact
                  label={t('student.home.time')}
                  value={`${format.dateTime(new Date(next.startsAt), { timeStyle: 'short' })} – ${format.dateTime(new Date(next.endsAt), { timeStyle: 'short' })}`}
                />
                <Fact label={t('student.home.room')} value={next.room} />
              </View>
            </>
          ) : (
            <Text style={type.body}>{data ? t('student.home.noUpcoming') : ' '}</Text>
          )}
        </Card>

        <View style={styles.rowBetween}>
          <Text style={type.h2} accessibilityRole="header">
            {t('student.home.todayRest')}
          </Text>
          <Link href="/timetable" asChild>
            <Pressable accessibilityRole="link" style={styles.link} hitSlop={6}>
              <CalendarDays color={colors.primary} size={18} />
              <Text style={styles.linkText}>{t('student.home.timetable')}</Text>
            </Pressable>
          </Link>
        </View>
        {restOfToday.length === 0 ? (
          <Text style={type.secondary}>{t('student.home.noLessons')}</Text>
        ) : (
          <View style={styles.list}>
            {restOfToday.map((l, i) => {
              const pct = pctFor(l.subject.id);
              const stat = data?.stats.find((s) => s.id === l.subject.id);
              return (
                <View key={l.id} style={[styles.listRow, i > 0 && styles.listDivider]}>
                  <Text style={styles.listTime}>
                    {format.dateTime(new Date(l.startsAt), { timeStyle: 'short' })}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={type.bodyStrong}>{l.subject.name}</Text>
                    <Text style={type.secondary}>
                      {t(`lessonType.${l.type}`)} · {l.room}
                    </Text>
                  </View>
                  {pct !== undefined && (
                    <Text style={[styles.pct, stat?.below && { color: colors.warning }]}>
                      {pct} %
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {data && (
          <Card>
            <View style={styles.semester}>
              <Ring
                pct={data.semester.percent}
                size={88}
                stroke={10}
                label={`${data.semester.percent} %`}
              >
                <Text style={styles.ringText}>{data.semester.percent} %</Text>
              </Ring>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={type.bodyStrong}>{t('student.home.semester')}</Text>
                <Text style={type.secondary}>
                  {t('student.home.semesterDetail', {
                    present: data.semester.present,
                    counted: data.semester.counted,
                    points: format.number(data.points),
                  })}
                </Text>
              </View>
            </View>
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Countdown({ lesson, now }: { lesson: TimetableLesson; now: Date }) {
  const t = useTranslations('student.home');
  const format = useFormatter();
  const start = new Date(lesson.startsAt);
  const minutes = minutesUntil(start, now);
  const label =
    minutes === 0
      ? t('now')
      : sameDay(start, now) && minutes < 180
        ? t('inMinutes', { minutes })
        : sameDay(start, addDays(now, 1))
          ? t('tomorrow')
          : format.dateTime(start, { weekday: 'short', day: 'numeric', month: 'numeric' });
  return <Text style={styles.countdown}>{label}</Text>;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={type.secondary}>{label}</Text>
      <Text style={type.bodyStrong}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: spacing.screenMobile, gap: 16 },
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
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: sizes.buttonMobilePrimary,
    backgroundColor: colors.amber,
    borderRadius: radii.cardLg,
    padding: 16,
  },
  liveTitle: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.onAmber },
  liveDetail: { fontFamily: fontFamily.body, fontSize: 14, color: colors.onAmber },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  countdown: {
    fontFamily: fontFamily.bodySemibold,
    fontSize: 13,
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  facts: { flexDirection: 'row', gap: 12 },
  fact: { flex: 1, backgroundColor: colors.bg, borderRadius: radii.button, padding: 12, gap: 2 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: sizes.touchMin },
  linkText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: colors.primary },
  list: { backgroundColor: colors.surface, borderRadius: radii.cardLg, paddingHorizontal: 16 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  listDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  listTime: { fontFamily: fontFamily.heading, fontSize: 16, color: colors.text, width: 52 },
  pct: { fontFamily: fontFamily.heading, fontSize: 16, color: colors.success },
  semester: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringText: { fontFamily: fontFamily.heading, fontSize: 20, color: colors.text },
});

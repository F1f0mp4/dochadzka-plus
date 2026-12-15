import {
  addDays,
  minutesUntil,
  sameDay,
  semesterStats,
  subjectStats,
  type SubjectStats,
} from '@dochadzka/shared/student';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { CalendarDays, ChevronRight, Flame } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFormatter, useNow, useTranslations } from 'use-intl';
import { Ring } from '@/components/Ring';
import { Card, Eyebrow } from '@/components/ui';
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
import { colors, fontFamily, hairline, onDark, radii, sizes, spacing, type } from '@/theme';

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
            <Eyebrow>
              {format.dateTime(now, { weekday: 'long', day: 'numeric', month: 'long' })}
            </Eyebrow>
            <Text style={type.h1} accessibilityRole="header">
              {t('student.home.greeting', { name: firstName })}
            </Text>
          </View>
          <View
            style={styles.streak}
            accessible
            accessibilityLabel={t('student.home.streak', { count: data?.streak ?? 0 })}
          >
            <Flame size={16} color={colors.onLime} />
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
            <View style={styles.liveDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.liveTitle}>{t('student.home.quizLive')}</Text>
              <Text style={styles.liveDetail}>
                {t('student.home.quizLiveDetail', { subject: data.live.subject ?? '' })}
              </Text>
            </View>
            <ChevronRight color={colors.onLime} size={22} />
          </Pressable>
        )}

        <Card ink>
          <View style={styles.rowBetween}>
            <Eyebrow dark>{t('student.home.nextLesson')}</Eyebrow>
            {next && <Countdown lesson={next} now={now} />}
          </View>
          {next ? (
            <>
              <View style={{ gap: 4 }}>
                <Text style={[type.h1, { color: colors.onPrimary, fontSize: 30, lineHeight: 34 }]}>
                  {next.subject.name}
                </Text>
                <Text style={[type.secondary, { color: onDark.muted }]}>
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
            <Text style={[type.body, { color: onDark.muted }]}>
              {data ? t('student.home.noUpcoming') : ' '}
            </Text>
          )}
        </Card>

        <View style={styles.rowBetween}>
          <Text style={type.h2} accessibilityRole="header">
            {t('student.home.todayRest')}
          </Text>
          <Link href="/timetable" asChild>
            <Pressable accessibilityRole="link" style={styles.link} hitSlop={6}>
              <CalendarDays color={colors.text} size={18} />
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
                    <Text style={[styles.pct, stat?.below && { color: colors.danger }]}>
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
                stroke={8}
                label={`${data.semester.percent} %`}
              >
                <Text style={styles.ringText}>{data.semester.percent} %</Text>
              </Ring>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={type.h2}>{t('student.home.semester')}</Text>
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
      <Text style={[type.eyebrow, { color: onDark.faint }]}>{label}</Text>
      <Text
        style={[type.bodyStrong, { color: colors.onPrimary, fontFamily: fontFamily.monoMedium }]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: spacing.screenMobile, gap: 18, paddingBottom: 32 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 12,
    marginTop: 12,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: hairline,
  },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.lime,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
  },
  streakText: { fontFamily: fontFamily.monoMedium, fontSize: 13, color: colors.onLime },
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: sizes.buttonMobilePrimary,
    backgroundColor: colors.lime,
    borderRadius: radii.cardLg,
    padding: 16,
  },
  liveDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.onLime,
    marginHorizontal: 4,
  },
  liveTitle: {
    fontFamily: fontFamily.heading,
    fontSize: 18,
    letterSpacing: -0.4,
    color: colors.onLime,
  },
  liveDetail: { fontFamily: fontFamily.body, fontSize: 14, color: colors.onLime },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  countdown: {
    fontFamily: fontFamily.monoMedium,
    fontSize: 12,
    color: colors.onLime,
    backgroundColor: colors.lime,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  facts: { flexDirection: 'row', gap: 10 },
  fact: {
    flex: 1,
    borderWidth: 1,
    borderColor: onDark.line,
    borderRadius: radii.card,
    padding: 12,
    gap: 4,
  },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: sizes.touchMin },
  linkText: {
    fontFamily: fontFamily.bodyMedium,
    fontSize: 15,
    color: colors.text,
    textDecorationLine: 'underline',
  },
  list: { borderTopWidth: 1, borderTopColor: colors.text },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: hairline,
  },
  listDivider: {},
  listTime: { fontFamily: fontFamily.monoMedium, fontSize: 15, color: colors.text, width: 52 },
  pct: { fontFamily: fontFamily.monoMedium, fontSize: 15, color: colors.text },
  semester: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringText: {
    fontFamily: fontFamily.heading,
    fontSize: 20,
    letterSpacing: -0.6,
    color: colors.text,
  },
});

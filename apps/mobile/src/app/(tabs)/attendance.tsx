import type { AttendanceStatus } from '@dochadzka/shared';
import {
  dayKey,
  monthGrid,
  sameDay,
  subjectStats,
  type SubjectStats,
} from '@dochadzka/shared/student';
import { useFocusEffect } from 'expo-router';
import { ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFormatter, useTranslations } from 'use-intl';
import { Card, Screen, Segmented, StatusChip } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { loadAttendance, loadSubjects, type AttendanceEntry } from '@/lib/student';
import { colors, fontFamily, hairlineStrong, radii, sizes, type } from '@/theme';

type View_ = 'subjects' | 'calendar';

/** S6 Dochádzka — per-subject progress against the minimum, recent lessons, calendar. */
export default function AttendanceScreen() {
  const t = useTranslations('student.attendance');
  const { profile } = useAuth();
  const [view, setView] = useState<View_>('subjects');
  const [entries, setEntries] = useState<AttendanceEntry[] | null>(null);
  const [stats, setStats] = useState<SubjectStats[]>([]);
  const [selected, setSelected] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!profile) return;
      let alive = true;
      Promise.all([loadAttendance(profile.id), loadSubjects()])
        .then(([a, s]) => {
          if (!alive) return;
          setEntries(a);
          setStats(subjectStats(a, s));
        })
        .catch(() => alive && setEntries([]));
      return () => {
        alive = false;
      };
    }, [profile]),
  );

  const current = stats.find((s) => s.id === selected) ?? stats[0];

  return (
    <Screen>
      <Text style={[type.h1, { marginTop: 12 }]} accessibilityRole="header">
        {t('title')}
      </Text>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { key: 'subjects', label: t('subjects') },
          { key: 'calendar', label: t('calendar') },
        ]}
      />
      {entries === null ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
      ) : view === 'subjects' ? (
        <>
          {stats.map((s) => (
            <SubjectCard
              key={s.id}
              stat={s}
              active={current?.id === s.id}
              onPress={() => setSelected(s.id)}
            />
          ))}
          {current && (
            <Recent subject={current} entries={entries.filter((e) => e.subjectId === current.id)} />
          )}
        </>
      ) : (
        <Calendar entries={entries} />
      )}
    </Screen>
  );
}

export function SubjectCard({
  stat,
  active,
  onPress,
}: {
  stat: SubjectStats;
  active: boolean;
  onPress: () => void;
}) {
  const t = useTranslations('student.attendance');
  const warn = stat.below;
  const empty = stat.counted === 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.subject, active && styles.subjectActive]}
    >
      <View style={styles.rowBetween}>
        <Text style={[type.h2, { flex: 1, fontSize: 19 }]}>{stat.name}</Text>
        <Text style={[styles.percent, warn && { color: colors.warning }]}>
          {empty ? '—' : `${stat.percent} %`}
        </Text>
      </View>
      <View
        style={styles.track}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('minimumMarker', { min: stat.minAttendancePct })}
        accessibilityValue={{ min: 0, max: 100, now: stat.percent }}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${stat.percent}%`,
              backgroundColor: warn ? colors.warningBright : colors.text,
            },
          ]}
        />
        <View style={[styles.marker, { left: `${stat.minAttendancePct}%` }]} />
      </View>
      {warn ? (
        <View style={styles.warning}>
          <TriangleAlert color={colors.warning} size={16} />
          <Text style={styles.warningText}>
            {stat.needed === null
              ? t('cannotReach', { min: stat.minAttendancePct })
              : t('needMore', { min: stat.minAttendancePct, count: stat.needed })}
          </Text>
        </View>
      ) : (
        <Text style={type.secondary}>
          {t('detail', {
            present: stat.present,
            counted: stat.counted,
            min: stat.minAttendancePct,
          })}
        </Text>
      )}
    </Pressable>
  );
}

export function Recent({
  subject,
  entries,
}: {
  subject: SubjectStats;
  entries: AttendanceEntry[];
}) {
  const t = useTranslations('student.attendance');
  const ts = useTranslations('status');
  const format = useFormatter();
  return (
    <>
      <Text style={[type.h2, { marginTop: 8 }]} accessibilityRole="header">
        {t('recent', { subject: subject.name })}
      </Text>
      {entries.length === 0 ? (
        <Text style={type.secondary}>{t('noRecords')}</Text>
      ) : (
        <Card>
          {entries.slice(0, 8).map((e, i) => (
            <View key={e.lessonId} style={[styles.rowBetween, i > 0 && styles.divider]}>
              <Text style={styles.date}>
                {format.dateTime(new Date(e.startsAt), { day: 'numeric', month: 'numeric' })}
              </Text>
              <Text style={[type.secondary, { flex: 1 }]}>
                {e.scorePct === null ? t('noQuiz') : t('quizScore', { score: e.scorePct })}
              </Text>
              <StatusChip status={e.status} label={ts(e.status)} />
            </View>
          ))}
        </Card>
      )}
    </>
  );
}

const DOT: Record<AttendanceStatus, string> = {
  present: colors.success,
  absent: colors.danger,
  excused: colors.textSecondary,
};

export function Calendar({ entries }: { entries: AttendanceEntry[] }) {
  const t = useTranslations('student.attendance');
  const ts = useTranslations('status');
  const format = useFormatter();
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const grid = useMemo(() => monthGrid(month.y, month.m), [month]);
  const byDay = useMemo(() => {
    const map = new Map<string, AttendanceStatus[]>();
    for (const e of entries)
      map.set(dayKey(e.startsAt), [...(map.get(dayKey(e.startsAt)) ?? []), e.status]);
    return map;
  }, [entries]);
  const shift = (delta: number) =>
    setMonth(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  const weekdays = grid[1]!.map((d) => format.dateTime(d!, { weekday: 'narrow' }));
  const today = new Date();

  return (
    <Card>
      <View style={styles.rowBetween}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('previousMonth')}
          onPress={() => shift(-1)}
          style={styles.iconButton}
        >
          <ChevronLeft color={colors.primary} size={22} />
        </Pressable>
        <Text
          style={[type.bodyStrong, { textTransform: 'capitalize' }]}
          accessibilityLiveRegion="polite"
        >
          {format.dateTime(new Date(month.y, month.m, 1), { month: 'long', year: 'numeric' })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('nextMonth')}
          onPress={() => shift(1)}
          style={styles.iconButton}
        >
          <ChevronRight color={colors.primary} size={22} />
        </Pressable>
      </View>
      <View style={styles.week}>
        {weekdays.map((w, i) => (
          <Text key={i} style={[type.secondary, styles.cell, { textAlign: 'center' }]}>
            {w}
          </Text>
        ))}
      </View>
      {grid.map((week, wi) => (
        <View key={wi} style={styles.week}>
          {week.map((d, di) => {
            if (!d) return <View key={di} style={styles.cell} />;
            const statuses = byDay.get(dayKey(d)) ?? [];
            return (
              <View
                key={di}
                style={[styles.cell, styles.day, sameDay(d, today) && styles.today]}
                accessible
                accessibilityLabel={
                  statuses.length
                    ? t('dayLabel', {
                        date: format.dateTime(d, { day: 'numeric', month: 'long' }),
                        statuses: statuses.map((s) => ts(s)).join(', '),
                      })
                    : format.dateTime(d, { day: 'numeric', month: 'long' })
                }
              >
                <Text style={styles.dayNum}>{d.getDate()}</Text>
                <View style={styles.dots}>
                  {statuses.slice(0, 3).map((s, i) => (
                    <View key={i} style={[styles.dot, { backgroundColor: DOT[s] }]} />
                  ))}
                </View>
              </View>
            );
          })}
        </View>
      ))}
      <View style={styles.legend} accessibilityLabel={t('legend')}>
        {(['present', 'absent', 'excused'] as const).map((s) => (
          <View key={s} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: DOT[s] }]} />
            <Text style={type.secondary}>{ts(s)}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  subject: {
    backgroundColor: colors.surface,
    borderRadius: radii.cardLg,
    padding: 18,
    gap: 12,
    borderWidth: 1.5,
    borderColor: hairlineStrong,
  },
  subjectActive: { borderColor: colors.text },
  percent: {
    fontFamily: fontFamily.monoMedium,
    fontSize: 18,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.track,
    overflow: 'visible',
    justifyContent: 'center',
  },
  fill: { height: 6, borderRadius: 3 },
  marker: {
    position: 'absolute',
    width: 1.5,
    height: 16,
    marginLeft: -1,
    backgroundColor: colors.text,
  },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  warningText: {
    flex: 1,
    fontFamily: fontFamily.bodySemibold,
    fontSize: 14,
    color: colors.warning,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: hairlineStrong,
    paddingTop: 12,
  },
  date: { fontFamily: fontFamily.monoMedium, fontSize: 13, color: colors.text, width: 64 },
  iconButton: {
    minWidth: sizes.touchMin,
    minHeight: sizes.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  week: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center' },
  day: { minHeight: 46, paddingVertical: 6, borderRadius: radii.pill, gap: 4 },
  today: { backgroundColor: colors.lime },
  dayNum: { fontFamily: fontFamily.bodyMedium, fontSize: 15, color: colors.text },
  dots: { flexDirection: 'row', gap: 3, minHeight: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  legend: { flexDirection: 'row', gap: 16, justifyContent: 'center', marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});

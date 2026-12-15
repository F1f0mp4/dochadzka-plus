import { BADGE_KEYS, type BadgeKey } from '@dochadzka/shared';
import { LOCALES } from '@dochadzka/shared/i18n';
import { onboardingSchema } from '@dochadzka/shared/schemas';
import { useFocusEffect } from 'expo-router';
import { Award, CalendarCheck, Flame, Lock, Pencil, Star, Trophy } from 'lucide-react-native';
import { useCallback, useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button, Card, Field, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useLocaleSetting } from '@/lib/i18n';
import {
  cancelLessonReminders,
  registerPushToken,
  requestNotifications,
  unregisterPushToken,
} from '@/lib/notifications';
import {
  loadAttendance,
  loadGamification,
  loadGroups,
  type AttendanceEntry,
  type Gamification,
} from '@/lib/student';
import { supabase } from '@/lib/supabase';
import { colors, fontFamily, hairlineStrong, radii, sizes, type } from '@/theme';

const BADGE_ICON: Record<BadgeKey, (color: string) => ReactNode> = {
  perfect_week: (c) => <CalendarCheck color={c} size={26} />,
  top3: (c) => <Trophy color={c} size={26} />,
  perfect_score: (c) => <Star color={c} size={26} />,
  streak_10: (c) => <Flame color={c} size={26} />,
};

/** S8 Profil — identity, points, badges, streak history, settings, logout. */
export default function ProfileScreen() {
  const t = useTranslations();
  const { profile, refreshProfile, signOut } = useAuth();
  const { locale, setLocale } = useLocaleSetting();
  const [game, setGame] = useState<Gamification | null>(null);
  const [groups, setGroups] = useState<string[]>([]);
  const [history, setHistory] = useState<AttendanceEntry[]>([]);
  const [denied, setDenied] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!profile) return;
      let alive = true;
      Promise.all([
        loadGamification(profile.id),
        loadGroups(profile.id),
        loadAttendance(profile.id),
      ])
        .then(([g, gr, a]) => {
          if (!alive) return;
          setGame(g);
          setGroups(gr);
          setHistory(a.slice(0, 14).reverse());
        })
        .catch(() => undefined);
      return () => {
        alive = false;
      };
    }, [profile]),
  );

  if (!profile) return null;

  const update = async (patch: { notifications_enabled?: boolean; show_real_name?: boolean }) => {
    await supabase.from('profiles').update(patch).eq('id', profile.id);
    await refreshProfile();
  };

  const toggleNotifications = async (on: boolean) => {
    setDenied(false);
    if (on) {
      const granted = await requestNotifications(t('push.channel'));
      if (!granted) {
        setDenied(true);
        return;
      }
      await update({ notifications_enabled: true });
      await registerPushToken(profile.id);
    } else {
      await update({ notifications_enabled: false });
      await Promise.all([unregisterPushToken(), cancelLessonReminders()]);
    }
  };

  const earned = new Set(game?.badges.map((b) => b.key));

  return (
    <Screen>
      <Text style={[type.h1, { marginTop: 12 }]} accessibilityRole="header">
        {profile.full_name}
      </Text>

      <Identity />

      <View style={styles.tiles}>
        <Tile
          icon={<Award color={colors.text} size={20} />}
          value={String(game?.points ?? 0)}
          label={t('student.profile.points')}
        />
        <Tile
          icon={<Flame color={colors.signal} size={20} />}
          value={String(game?.streak ?? 0)}
          label={t('student.profile.streak')}
        />
        <Tile
          icon={<Trophy color={colors.text} size={20} />}
          value={String(game?.bestStreak ?? 0)}
          label={t('student.profile.bestStreak')}
        />
      </View>

      <Text style={type.h2} accessibilityRole="header">
        {t('student.profile.badges')}
      </Text>
      <View style={styles.badges}>
        {BADGE_KEYS.map((key) => {
          const has = earned.has(key);
          return (
            <View
              key={key}
              style={[styles.badge, !has && styles.badgeLocked]}
              accessible
              accessibilityLabel={`${t(`student.badges.${key}.title`)}. ${t(`student.badges.${key}.hint`)}.${has ? '' : ` ${t('student.profile.badgeLocked')}.`}`}
            >
              <View
                style={[styles.badgeIcon, { backgroundColor: has ? colors.lime : colors.track }]}
              >
                {has ? (
                  BADGE_ICON[key](colors.onLime)
                ) : (
                  <Lock color={colors.textSecondary} size={22} />
                )}
              </View>
              <Text style={[type.label, { textAlign: 'center' }]}>
                {t(`student.badges.${key}.title`)}
              </Text>
              <Text style={[type.secondary, { textAlign: 'center', fontSize: 12 }]}>
                {t(`student.badges.${key}.hint`)}
              </Text>
            </View>
          );
        })}
      </View>

      {history.length > 0 && (
        <Card>
          <Text style={type.label}>{t('student.profile.history')}</Text>
          <View
            style={styles.history}
            accessible
            accessibilityLabel={history.map((h) => t(`status.${h.status}`)).join(', ')}
          >
            {history.map((h) => (
              <View
                key={h.lessonId}
                style={[
                  styles.historyDot,
                  {
                    backgroundColor:
                      h.status === 'present'
                        ? colors.success
                        : h.status === 'absent'
                          ? colors.danger
                          : colors.inputBorder,
                  },
                ]}
              />
            ))}
          </View>
        </Card>
      )}

      <Text style={type.h2} accessibilityRole="header">
        {t('student.profile.settings')}
      </Text>
      <Card>
        <SwitchRow
          label={t('student.profile.notifications')}
          hint={t('student.profile.notificationsHint')}
          value={profile.notifications_enabled}
          onChange={(v) => void toggleNotifications(v)}
        />
        {denied && (
          <View style={{ gap: 8 }}>
            <Notice tone="danger">{t('student.profile.notificationsDenied')}</Notice>
            <Button
              label={t('student.profile.openSettings')}
              variant="secondary"
              onPress={() => void Linking.openSettings()}
            />
          </View>
        )}
        <View style={styles.divider} />
        <SwitchRow
          label={t('student.profile.showRealName')}
          hint={t('student.profile.showRealNameHint')}
          value={profile.show_real_name}
          onChange={(v) => void update({ show_real_name: v })}
        />
        <View style={styles.divider} />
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
      <Notice>{t('privacy.projectorNames')}</Notice>
      <Button label={t('common.logout')} variant="secondary" onPress={() => void signOut()} />
      {groups.length > 0 && (
        <Text style={[type.secondary, { textAlign: 'center' }]}>
          {t('student.profile.groups')}: {groups.join(', ')}
        </Text>
      )}
    </Screen>
  );
}

/** Nickname, ISIC and e-mail, with inline editing of the first two. */
function Identity() {
  const t = useTranslations();
  const { profile, refreshProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [isic, setIsic] = useState(profile?.isic_number ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  if (!profile) return null;

  const save = async () => {
    const parsed = onboardingSchema.safeParse({ nickname, isic_number: isic });
    if (!parsed.success) {
      setError(t('common.error'));
      return;
    }
    setBusy(true);
    const { error: err } = await supabase
      .from('profiles')
      .update({ nickname: parsed.data.nickname, isic_number: parsed.data.isic_number || null })
      .eq('id', profile.id);
    setBusy(false);
    if (err) setError(t('common.error'));
    else {
      await refreshProfile();
      setEditing(false);
    }
  };

  return (
    <Card>
      {editing ? (
        <>
          <Field
            label={t('student.profile.nickname')}
            value={nickname}
            onChangeText={setNickname}
            maxLength={24}
            error={error}
          />
          <Field
            label={t('student.profile.isic')}
            value={isic}
            onChangeText={setIsic}
            autoCapitalize="characters"
          />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Button
                label={t('common.cancel')}
                variant="secondary"
                onPress={() => setEditing(false)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label={t('student.profile.save')}
                onPress={() => void save()}
                loading={busy}
              />
            </View>
          </View>
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, gap: 12 }}>
              <Row label={t('student.profile.nickname')} value={profile.nickname ?? '—'} />
              <Row label={t('student.profile.isic')} value={profile.isic_number ?? '—'} />
              <Row label={t('student.profile.email')} value={profile.email} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('student.profile.edit')}
              onPress={() => {
                setNickname(profile.nickname ?? '');
                setIsic(profile.isic_number ?? '');
                setError(undefined);
                setEditing(true);
              }}
              style={styles.iconButton}
            >
              <Pencil color={colors.text} size={20} />
            </Pressable>
          </View>
        </>
      )}
    </Card>
  );
}

function SwitchRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={type.bodyStrong}>{label}</Text>
        <Text style={type.secondary}>{hint}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.inputBorder }}
        thumbColor={colors.surface}
      />
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={type.eyebrow}>{label}</Text>
      <Text style={type.bodyStrong}>{value}</Text>
    </View>
  );
}

function Tile({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${value} ${label}`}>
      {icon}
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={type.eyebrow}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 12 },
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: hairlineStrong,
    padding: 14,
    gap: 6,
  },
  tileValue: {
    fontFamily: fontFamily.heading,
    fontSize: 22,
    letterSpacing: -0.8,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  badge: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: hairlineStrong,
    padding: 14,
    alignItems: 'center',
    gap: 8,
  },
  badgeLocked: { opacity: 0.7, borderStyle: 'dashed' },
  badgeIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  history: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  historyDot: { width: 16, height: 16, borderRadius: 8 },
  divider: { height: 1, backgroundColor: hairlineStrong },
  iconButton: {
    minWidth: sizes.touchMin,
    minHeight: sizes.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: { flexDirection: 'row', gap: 8 },
  segmentItem: {
    flex: 1,
    minHeight: sizes.touchMin,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: hairlineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  segmentText: {
    fontFamily: fontFamily.monoMedium,
    fontSize: 13,
    letterSpacing: 0.8,
    color: colors.text,
  },
});

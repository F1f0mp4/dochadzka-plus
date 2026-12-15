import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Check,
  CircleAlert,
  CircleCheck,
  Flame,
  Medal,
  Star,
  Trophy,
  X,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Ring } from '@/components/Ring';
import { Button, Card, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { loadResult, type QuizResult } from '@/lib/quiz';
import { colors, fontFamily, hairline, hairlineStrong, radii, type } from '@/theme';

const LETTERS = ['A', 'B', 'C', 'D'];

/** S5 Výsledok — score ring, attendance outcome, rank/points/streak, answer review. */
export default function ResultScreen() {
  const t = useTranslations('student.result');
  const router = useRouter();
  const { profile } = useAuth();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const [result, setResult] = useState<QuizResult | null | undefined>(undefined);

  useEffect(() => {
    if (!profile) return;
    let alive = true;
    loadResult(sessionId, profile.id).then((r) => alive && setResult(r));
    return () => {
      alive = false;
    };
  }, [sessionId, profile]);

  if (result === undefined) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} size="large" style={{ flex: 1 }} />
      </Screen>
    );
  }
  if (result === null) {
    return (
      <Screen>
        <Text style={[type.h1, { marginTop: 12 }]}>{t('title')}</Text>
        <Card>
          <Text style={type.body}>{t('pending')}</Text>
        </Card>
        <Button label={t('home')} onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  // Attendance follows the record (a teacher override wins over the quiz outcome).
  const present = result.status ? result.status !== 'absent' : result.passed;
  return (
    <Screen>
      <Text style={[type.h1, { marginTop: 12 }]} accessibilityRole="header">
        {t('title')}
      </Text>

      <View style={styles.ringWrap}>
        <Ring
          pct={result.scorePct}
          stroke={10}
          color={present ? colors.limeDeep : colors.text}
          label={`${result.scorePct} %`}
        >
          <Text style={styles.ringText}>{result.scorePct} %</Text>
        </Ring>
        <Text style={type.bodyStrong}>
          {t('correct', { correct: result.correct, total: result.total })}
        </Text>
      </View>

      <View
        style={[
          styles.outcome,
          { backgroundColor: present ? colors.successSoft : colors.dangerSoft },
        ]}
        accessibilityRole="summary"
      >
        {present ? (
          <CircleCheck color={colors.success} size={28} />
        ) : (
          <CircleAlert color={colors.danger} size={28} />
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.outcomeTitle, { color: present ? colors.success : colors.danger }]}>
            {present ? t('present') : t('absent')}
          </Text>
          <Text style={[type.secondary, { color: present ? colors.success : colors.danger }]}>
            {present
              ? t('needed', { threshold: result.threshold, score: result.scorePct })
              : t('contact')}
          </Text>
        </View>
      </View>

      <View style={styles.tiles}>
        <Tile
          icon={<Medal color={colors.text} size={20} />}
          value={`${result.rank}.`}
          label={t('rankOf', { total: result.participants })}
        />
        <Tile
          icon={<Star color={colors.text} size={20} />}
          value={String(result.points)}
          label={t('points')}
        />
        <Tile
          icon={<Flame color={colors.signal} size={20} />}
          value={String(result.streak)}
          label={t('streak')}
        />
      </View>

      {result.rank <= 3 && (
        <View style={styles.podium}>
          <Trophy color={colors.onLime} size={28} />
          <View style={{ flex: 1 }}>
            <Text style={styles.podiumTitle}>{t('podium')}</Text>
            <Text style={styles.podiumHint}>{t('podiumHint')}</Text>
          </View>
        </View>
      )}

      <Text style={type.h2} accessibilityRole="header">
        {t('review')}
      </Text>
      {result.review.map((r, i) => (
        <Card key={r.questionId}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <View
              style={[
                styles.badge,
                { backgroundColor: r.isCorrect ? colors.successSoft : colors.dangerSoft },
              ]}
            >
              {r.isCorrect ? (
                <Check color={colors.success} size={18} />
              ) : (
                <X color={colors.danger} size={18} />
              )}
            </View>
            <Text style={[type.bodyStrong, { flex: 1 }]}>
              {i + 1}. {r.text}
            </Text>
          </View>
          {!r.isCorrect && (
            <Text style={[type.secondary, { color: colors.danger }]}>
              {t('you', {
                answer:
                  r.chosenIndex === null
                    ? t('noAnswer')
                    : `${LETTERS[r.chosenIndex]} · ${r.options[r.chosenIndex]}`,
              })}
            </Text>
          )}
          {r.correctIndex !== null && (
            <Text style={[type.secondary, { color: colors.success }]}>
              {t('correctAnswer', {
                answer: `${LETTERS[r.correctIndex]} · ${r.options[r.correctIndex]}`,
              })}
            </Text>
          )}
        </Card>
      ))}

      <Button label={t('home')} onPress={() => router.replace('/')} />
    </Screen>
  );
}

function Tile({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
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
  ringWrap: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  ringText: {
    fontFamily: fontFamily.heading,
    fontSize: 44,
    letterSpacing: -1.8,
    color: colors.text,
  },
  outcome: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radii.cardLg,
    borderWidth: 1,
    borderColor: hairline,
    padding: 16,
  },
  outcomeTitle: { fontFamily: fontFamily.heading, fontSize: 20, letterSpacing: -0.4 },
  tiles: { flexDirection: 'row', gap: 12 },
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: hairlineStrong,
    padding: 14,
    gap: 6,
    alignItems: 'flex-start',
  },
  tileValue: {
    fontFamily: fontFamily.heading,
    fontSize: 24,
    letterSpacing: -0.8,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  podium: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.lime,
    borderRadius: radii.cardLg,
    padding: 16,
  },
  podiumTitle: {
    fontFamily: fontFamily.heading,
    fontSize: 18,
    letterSpacing: -0.4,
    color: colors.onLime,
  },
  podiumHint: { fontFamily: fontFamily.body, fontSize: 14, color: colors.onLime },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

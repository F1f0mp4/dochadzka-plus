import { answerColors, onAnswerColors } from '@dochadzka/ui';
import { remainingMs, type StudentQuizState } from '@dochadzka/shared/schemas';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Check, CircleCheck, Clock, Hourglass, Pause, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslations } from 'use-intl';
import { submitAnswer, useQuizState } from '@/lib/quiz';
import { useNow } from '@/lib/useNow';
import { colors, fontFamily, radii, sizes } from '@/theme';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** S3 waiting room → S4 questions → hand-off to S5 once results are ready. */
export default function QuizSession() {
  const t = useTranslations('student.quiz');
  const router = useRouter();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { state, receivedAt, error, refresh } = useQuizState(sessionId);

  const done =
    state && (state.status === 'finished' || state.status === 'confirmed') && state.results_ready;
  useEffect(() => {
    if (done) router.replace({ pathname: '/result/[sessionId]', params: { sessionId } });
  }, [done, router, sessionId]);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar style="light" />
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('leave')}
          onPress={() => router.back()}
          hitSlop={8}
          style={styles.iconButton}
        >
          <X color={colors.onNight} size={24} />
        </Pressable>
      </View>
      {error === 'not_participant' ? (
        <Centered icon={<X color={colors.onNight} size={40} />} title={t('errors.invalid_code')} />
      ) : !state ? (
        <ActivityIndicator color={colors.onNight} size="large" style={{ flex: 1 }} />
      ) : state.status === 'lobby' ? (
        <Centered
          icon={<CircleCheck color={colors.lime} size={48} />}
          title={t('joinedTitle')}
          hint={t('waitingHint')}
        />
      ) : state.status === 'running' && state.paused ? (
        <Centered icon={<Pause color={colors.onNight} size={48} />} title={t('paused')} />
      ) : state.status === 'running' && state.question && !state.answered ? (
        <Question
          key={state.question.id}
          sessionId={sessionId}
          state={state}
          receivedAt={receivedAt}
          onSent={refresh}
        />
      ) : state.status === 'running' ? (
        <Waiting state={state} receivedAt={receivedAt} />
      ) : (
        <Centered
          icon={<Hourglass color={colors.onNight} size={48} />}
          title={t('finished')}
          hint={t('computing')}
        />
      )}
    </SafeAreaView>
  );
}

function Centered({ icon, title, hint }: { icon: React.ReactNode; title: string; hint?: string }) {
  return (
    <View style={styles.centered} accessibilityLiveRegion="polite">
      {icon}
      <Text style={styles.centeredTitle} accessibilityRole="header">
        {title}
      </Text>
      {hint && <Text style={styles.centeredHint}>{hint}</Text>}
    </View>
  );
}

function Header({ state, receivedAt }: { state: StudentQuizState; receivedAt: number }) {
  const t = useTranslations('student.quiz');
  const now = useNow();
  const left = remainingMs(state.question_deadline, state.server_now, receivedAt, now);
  const seconds = Math.ceil(left / 1000);
  const fraction = Math.min(1, left / (state.seconds_per_question * 1000));
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.headerRow}>
        <Text style={styles.counter}>
          {t('question', { n: state.current_index + 1, total: state.total })}
        </Text>
        <View style={styles.timer} accessibilityLabel={t('secondsLeft', { seconds })}>
          <Clock color={seconds <= 5 ? colors.signal : colors.onNight} size={18} />
          <Text style={[styles.timerText, seconds <= 5 && { color: colors.signal }]}>
            {seconds} s
          </Text>
        </View>
      </View>
      <View
        style={styles.track}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={[styles.trackFill, { width: `${fraction * 100}%` }]} />
      </View>
    </View>
  );
}

function Question({
  sessionId,
  state,
  receivedAt,
  onSent,
}: {
  sessionId: string;
  state: StudentQuizState;
  receivedAt: number;
  onSent: () => Promise<void>;
}) {
  const t = useTranslations('student.quiz');
  const [choice, setChoice] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = state.question!;
  const options =
    q.type === 'true_false' && q.options.length === 0
      ? [t('trueLabel'), t('falseLabel')]
      : q.options;

  const confirm = async () => {
    if (choice === null) return;
    setSending(true);
    setError(null);
    const r = await submitAnswer(sessionId, q.id, choice);
    setSending(false);
    if (
      r.ok ||
      r.error === 'already_answered' ||
      r.error === 'wrong_question' ||
      r.error === 'too_late'
    ) {
      await onSent();
      if (!r.ok && r.error === 'too_late') setError(t('timeUp'));
    } else {
      setError(t('submitError'));
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <Header state={state} receivedAt={receivedAt} />
      <View style={styles.questionCard}>
        {q.source_ref && (
          <Text style={styles.sourceChip}>
            {q.source === 'recording'
              ? t('fromRecording', { ref: q.source_ref })
              : t('fromSlide', { ref: q.source_ref })}
          </Text>
        )}
        <Text style={styles.questionText} accessibilityRole="header">
          {q.text}
        </Text>
      </View>
      <View style={{ gap: 12 }} accessibilityRole="radiogroup">
        {options.map((text, i) => {
          const selected = choice === i;
          return (
            <Pressable
              key={i}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={t('answerLabel', { letter: LETTERS[i]!, text })}
              onPress={() => setChoice(i)}
              style={({ pressed }) => [
                styles.answer,
                { backgroundColor: answerColors[i] },
                selected && styles.answerSelected,
                pressed && { transform: [{ scale: 0.985 }] },
              ]}
            >
              <View style={[styles.letter, { backgroundColor: `${onAnswerColors[i]}26` }]}>
                <Text style={[styles.letterText, { color: onAnswerColors[i] }]}>{LETTERS[i]}</Text>
              </View>
              <Text style={[styles.answerText, { color: onAnswerColors[i] }]}>{text}</Text>
              {selected && <Check color={onAnswerColors[i]} size={26} strokeWidth={3} />}
            </Pressable>
          );
        })}
      </View>
      {error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: choice === null || sending, busy: sending }}
        disabled={choice === null || sending}
        onPress={() => void confirm()}
        style={({ pressed }) => [
          styles.confirm,
          (choice === null || sending) && { opacity: 0.5 },
          pressed && { transform: [{ scale: 0.98 }] },
        ]}
      >
        {sending ? (
          <ActivityIndicator color={colors.onLime} />
        ) : (
          <Text style={styles.confirmText}>{t('confirm')}</Text>
        )}
      </Pressable>
      <Text style={styles.note}>{t('revealNote')}</Text>
    </ScrollView>
  );
}

function Waiting({ state, receivedAt }: { state: StudentQuizState; receivedAt: number }) {
  const t = useTranslations('student.quiz');
  return (
    <View style={styles.body}>
      <Header state={state} receivedAt={receivedAt} />
      <Centered
        icon={<CircleCheck color={colors.lime} size={48} />}
        title={t('sent')}
        hint={t('sentHint')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 12 },
  iconButton: {
    minWidth: sizes.touchMin,
    minHeight: sizes.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flexGrow: 1, padding: 20, gap: 18 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  centeredTitle: {
    fontFamily: fontFamily.heading,
    fontSize: 28,
    letterSpacing: -0.8,
    color: colors.onPrimary,
    textAlign: 'center',
  },
  centeredHint: {
    fontFamily: fontFamily.body,
    fontSize: 16,
    color: colors.onNight,
    textAlign: 'center',
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  counter: {
    fontFamily: fontFamily.monoMedium,
    fontSize: 13,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.onNight,
  },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timerText: {
    fontFamily: fontFamily.monoMedium,
    fontSize: 20,
    color: colors.onPrimary,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(247,246,242,0.15)',
    overflow: 'hidden',
  },
  trackFill: { height: '100%', borderRadius: 3, backgroundColor: colors.lime },
  questionCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.cardLg,
    padding: 20,
    gap: 10,
  },
  sourceChip: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    color: colors.text,
    fontFamily: fontFamily.monoMedium,
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  questionText: {
    fontFamily: fontFamily.heading,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.text,
  },
  answer: {
    minHeight: 64,
    borderRadius: radii.buttonLg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 3,
    borderColor: 'transparent',
  },
  answerSelected: { borderColor: colors.lime },
  letter: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterText: { fontFamily: fontFamily.headingBold, fontSize: 18 },
  // ≥ 19 px bold = WCAG "large text", see onAnswerColors.
  answerText: { flex: 1, fontFamily: fontFamily.bodyBold, fontSize: 19, lineHeight: 24 },
  error: {
    fontFamily: fontFamily.bodySemibold,
    fontSize: 15,
    color: colors.signal,
    textAlign: 'center',
  },
  confirm: {
    minHeight: sizes.buttonMobilePrimary,
    borderRadius: radii.pill,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: { fontFamily: fontFamily.bodySemibold, fontSize: 17, color: colors.onLime },
  note: { fontFamily: fontFamily.body, fontSize: 14, color: colors.onNight, textAlign: 'center' },
});

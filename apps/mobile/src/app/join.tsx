import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button, Notice, Screen } from '@/components/ui';
import { joinQuiz, parseJoinCode } from '@/lib/quiz';
import { colors, type } from '@/theme';

/** Deep link from the projector QR: dochadzka://join?code=123456. */
export default function JoinLink() {
  const t = useTranslations('student.quiz');
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const parsed = parseJoinCode(code ?? '');
  const [joinError, setJoinError] = useState<string | null>(null);
  const error = parsed ? joinError : t('errors.invalid_code');

  useEffect(() => {
    if (!parsed) return;
    joinQuiz(parsed).then((r) => {
      if (r.ok)
        router.replace({ pathname: '/quiz/[sessionId]', params: { sessionId: r.sessionId } });
      else setJoinError(t(`errors.${r.error}`));
    });
  }, [parsed, router, t]);

  return (
    <Screen>
      <Text style={[type.h1, { marginTop: 12 }]} accessibilityRole="header">
        {t('join')}
      </Text>
      {error ? (
        <>
          <Notice tone="danger">{error}</Notice>
          <Button label={t('join')} onPress={() => router.replace('/quiz')} />
        </>
      ) : (
        <ActivityIndicator color={colors.primary} size="large" />
      )}
    </Screen>
  );
}

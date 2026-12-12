import { Text } from 'react-native';
import { useTranslations } from 'use-intl';
import { Card, Screen } from '@/components/ui';
import { type } from '@/theme';

/** S3 Pripojenie — joining arrives in Phase 3. */
export default function QuizScreen() {
  const t = useTranslations('student.quiz');
  return (
    <Screen>
      <Text style={[type.h1, { marginTop: 12 }]} accessibilityRole="header">
        {t('join')}
      </Text>
      <Card>
        <Text style={type.body}>{t('noLive')}</Text>
      </Card>
    </Screen>
  );
}

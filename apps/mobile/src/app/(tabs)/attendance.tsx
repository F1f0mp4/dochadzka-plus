import { Text } from 'react-native';
import { useTranslations } from 'use-intl';
import { Card, Screen } from '@/components/ui';
import { type } from '@/theme';

/** S6 Dochádzka — Phase 4. */
export default function AttendanceScreen() {
  const t = useTranslations();
  return (
    <Screen>
      <Text style={[type.h1, { marginTop: 12 }]} accessibilityRole="header">
        {t('student.attendance.title')}
      </Text>
      <Card>
        <Text style={type.body}>{t('teacher.comingSoon')}</Text>
      </Card>
    </Screen>
  );
}

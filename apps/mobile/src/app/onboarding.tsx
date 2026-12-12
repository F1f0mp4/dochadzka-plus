import { onboardingSchema } from '@dochadzka/shared/schemas';
import { useState } from 'react';
import { Text } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button, Card, Field, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { type } from '@/theme';

/** S1 first login: nickname (shown on the projector) and optional ISIC. Push permission comes in Phase 4. */
export default function OnboardingScreen() {
  const t = useTranslations();
  const { profile, refreshProfile } = useAuth();
  const [nickname, setNickname] = useState('');
  const [isic, setIsic] = useState(profile?.isic_number ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save() {
    const parsed = onboardingSchema.safeParse({ nickname, isic_number: isic });
    if (!parsed.success || !profile) {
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
    else await refreshProfile();
  }

  return (
    <Screen>
      <Text style={type.h1} accessibilityRole="header">
        {t('onboarding.title')}
      </Text>
      <Card>
        <Field
          label={t('onboarding.nicknameLabel')}
          hint={t('onboarding.nicknameHint')}
          value={nickname}
          onChangeText={setNickname}
          maxLength={24}
          autoCapitalize="words"
          error={error}
        />
        <Field
          label={t('onboarding.isicLabel')}
          value={isic}
          onChangeText={setIsic}
          autoCapitalize="characters"
        />
        <Button
          label={t('common.continue')}
          onPress={() => void save()}
          loading={busy}
          disabled={nickname.trim().length < 2}
        />
      </Card>
      <Notice>{t('privacy.projectorNames')}</Notice>
    </Screen>
  );
}

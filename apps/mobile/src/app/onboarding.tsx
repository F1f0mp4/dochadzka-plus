import { onboardingSchema } from '@dochadzka/shared/schemas';
import { Bell } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button, Card, Field, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { registerPushToken, requestNotifications } from '@/lib/notifications';
import { colors, type } from '@/theme';

/**
 * S1 first login: nickname (shown on the projector), optional ISIC, then notification permission
 * ("Dáme ti vedieť, keď začne kvíz"). The profile is saved after the last step, because a saved
 * nickname switches the app to the tabs.
 */
export default function OnboardingScreen() {
  const t = useTranslations();
  const { profile, refreshProfile } = useAuth();
  const [step, setStep] = useState<'profile' | 'notifications'>('profile');
  const [nickname, setNickname] = useState('');
  const [isic, setIsic] = useState(profile?.isic_number ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  function next() {
    const parsed = onboardingSchema.safeParse({ nickname, isic_number: isic });
    if (!parsed.success) {
      setError(t('common.error'));
      return;
    }
    setError(undefined);
    setStep('notifications');
  }

  async function finish(allowNotifications: boolean) {
    const parsed = onboardingSchema.safeParse({ nickname, isic_number: isic });
    if (!parsed.success || !profile) {
      setStep('profile');
      setError(t('common.error'));
      return;
    }
    setBusy(true);
    const granted = allowNotifications ? await requestNotifications(t('push.channel')) : false;
    const { error: err } = await supabase
      .from('profiles')
      .update({ nickname: parsed.data.nickname, isic_number: parsed.data.isic_number || null })
      .eq('id', profile.id);
    if (!err && granted) await registerPushToken(profile.id);
    setBusy(false);
    if (err) {
      setStep('profile');
      setError(t('common.error'));
    } else await refreshProfile();
  }

  if (step === 'notifications') {
    return (
      <Screen>
        <Text style={type.h1} accessibilityRole="header">
          {t('onboarding.notificationsTitle')}
        </Text>
        <Card>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: colors.lime,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Bell color={colors.onLime} size={26} />
          </View>
          <Text style={type.body}>{t('onboarding.notificationsBody')}</Text>
          <Button
            label={t('onboarding.notificationsAllow')}
            onPress={() => void finish(true)}
            loading={busy}
          />
          <Button
            label={t('onboarding.notificationsLater')}
            variant="secondary"
            onPress={() => void finish(false)}
            disabled={busy}
          />
        </Card>
      </Screen>
    );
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
        <Button label={t('common.continue')} onPress={next} disabled={nickname.trim().length < 2} />
      </Card>
      <Notice>{t('privacy.projectorNames')}</Notice>
    </Screen>
  );
}

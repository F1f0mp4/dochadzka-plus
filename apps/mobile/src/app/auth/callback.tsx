import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button, Notice, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

/** Deep-link target of the magic link (dochadzka://auth/callback?code=…). */
export default function AuthCallback() {
  const t = useTranslations();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [exchangeFailed, setExchangeFailed] = useState(false);
  const failed = !code || exchangeFailed;

  useEffect(() => {
    if (!code) return;
    supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
      if (error) setExchangeFailed(true);
      else router.replace('/');
    });
  }, [code]);

  return (
    <Screen scroll={false}>
      {failed ? (
        <>
          <Notice tone="danger">{t('auth.callbackError')}</Notice>
          <Button label={t('common.back')} onPress={() => router.replace('/login')} />
        </>
      ) : (
        <ActivityIndicator color={colors.primary} style={{ flex: 1 }} />
      )}
    </Screen>
  );
}

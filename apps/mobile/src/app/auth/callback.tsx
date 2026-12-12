import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button, Notice, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

/**
 * Deep-link target of email links: dochadzka://auth/callback?code=… (default link, same device only)
 * or ?token_hash=…&type=email (recommended template, any device).
 */
export default function AuthCallback() {
  const t = useTranslations();
  const { code, token_hash, type } = useLocalSearchParams<{
    code?: string;
    token_hash?: string;
    type?: string;
  }>();
  const [exchangeFailed, setExchangeFailed] = useState(false);
  const failed = (!code && !token_hash) || exchangeFailed;

  useEffect(() => {
    const request = token_hash
      ? supabase.auth.verifyOtp({ token_hash, type: type === 'signup' ? 'signup' : 'email' })
      : code
        ? supabase.auth.exchangeCodeForSession(code)
        : null;
    request?.then(({ error }) => {
      if (error) setExchangeFailed(true);
      else router.replace('/');
    });
  }, [code, token_hash, type]);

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

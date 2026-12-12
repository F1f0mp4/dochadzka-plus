import { universityEmailSchema } from '@dochadzka/shared/schemas';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button, Card, Field, Notice, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { devLoginEnabled, supabase, supabaseConfigured } from '@/lib/supabase';
import { type } from '@/theme';

/** S1 Prihlásenie — university email magic link (+ password sign-in for seeded dev accounts). */
export default function LoginScreen() {
  const t = useTranslations();
  const { session, profile, signOut } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();
  const [busy, setBusy] = useState(false);

  const signedInNonStudent = session && profile && profile.role !== 'student';

  async function sendLink() {
    const value = email.trim();
    if (!universityEmailSchema.safeParse(value).success) {
      setError(t('auth.invalidEmail'));
      return;
    }
    setError(undefined);
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithOtp({
      email: value,
      options: { emailRedirectTo: Linking.createURL('auth/callback') },
    });
    setBusy(false);
    if (err) setError(t('auth.requestFailed', { message: err.message }));
    else setSentTo(value);
  }

  async function devSignIn() {
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (err) setError(t('auth.requestFailed', { message: err.message }));
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'center', gap: 20 }}
      >
        <View style={{ gap: 6 }}>
          <Text style={type.h1} accessibilityRole="header">
            {t('brand.name')}
          </Text>
          <Text style={type.secondary}>{t('auth.subtitle')}</Text>
        </View>

        {!supabaseConfigured ? (
          <Notice tone="danger">
            Supabase is not configured: set EXPO_PUBLIC_SUPABASE_URL and
            EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
          </Notice>
        ) : signedInNonStudent ? (
          <Card>
            <Notice tone="danger">{t('auth.studentOnly')}</Notice>
            <Button label={t('common.logout')} variant="secondary" onPress={() => void signOut()} />
          </Card>
        ) : sentTo ? (
          <Notice tone="success">{t('auth.sent', { email: sentTo })}</Notice>
        ) : (
          <Card>
            <Field
              label={t('auth.emailLabel')}
              placeholder={t('auth.emailPlaceholder')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              error={error}
            />
            <Button label={t('auth.submit')} onPress={() => void sendLink()} loading={busy} />
            {devLoginEnabled && (
              <View style={{ gap: 12, marginTop: 8 }}>
                <Text style={type.secondary}>{t('auth.devLogin')}</Text>
                <Field
                  label={t('auth.devPassword')}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
                <Button
                  label={t('auth.devSubmit')}
                  variant="secondary"
                  onPress={() => void devSignIn()}
                  disabled={busy}
                />
              </View>
            )}
          </Card>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}

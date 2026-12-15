import { universityEmailSchema } from '@dochadzka/shared/schemas';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Button, Card, Field, Notice, Screen, Segmented } from '@/components/ui';
import { Wordmark } from '@/components/Wordmark';
import { useAuth } from '@/lib/auth';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { type } from '@/theme';

type Mode = 'password' | 'code';
const MIN_PASSWORD = 8;
/** The web build served by apps/web at /student offers a shared demo account (DEMO_LOGIN=true). */
const DEMO_LOGIN = Platform.OS === 'web' && process.env.EXPO_PUBLIC_DEMO_LOGIN === 'true';

/**
 * S1 Prihlásenie — email + password (sign in or create an account) or a 6-digit code from email.
 * Neither needs the email link to open inside the app.
 */
export default function LoginScreen() {
  const t = useTranslations();
  const { session, profile, signOut } = useAuth();
  const [mode, setMode] = useState<Mode>('password');
  const [signUp, setSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeSentTo, setCodeSentTo] = useState<string>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [busy, setBusy] = useState(false);

  const signedInNonStudent = session && profile && profile.role !== 'student';

  const validEmail = () => {
    const value = email.trim();
    if (!universityEmailSchema.safeParse(value).success) {
      setError(t('auth.invalidEmail'));
      return null;
    }
    return value;
  };

  async function submitPassword() {
    setError(undefined);
    setNotice(undefined);
    const value = validEmail();
    if (!value) return;
    if (password.length < MIN_PASSWORD) return setError(t('auth.invalidPassword'));
    setBusy(true);
    if (signUp) {
      const { data, error: err } = await supabase.auth.signUp({
        email: value,
        password,
        options: { emailRedirectTo: Linking.createURL('auth/callback') },
      });
      setBusy(false);
      if (err) return setError(t('auth.requestFailed', { message: err.message }));
      if (!data.session) {
        setSignUp(false);
        setNotice(t('auth.confirmEmail', { email: value }));
      }
      return; // With a session the auth listener moves on to onboarding / tabs.
    }
    const { error: err } = await supabase.auth.signInWithPassword({ email: value, password });
    setBusy(false);
    if (err) {
      setError(
        err.code === 'invalid_credentials'
          ? t('auth.wrongCredentials')
          : t('auth.requestFailed', { message: err.message }),
      );
    }
  }

  async function sendCode() {
    setError(undefined);
    const value = validEmail();
    if (!value) return;
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithOtp({
      email: value,
      options: { emailRedirectTo: Linking.createURL('auth/callback') },
    });
    setBusy(false);
    if (err) return setError(t('auth.requestFailed', { message: err.message }));
    setCodeSentTo(value);
  }

  async function verifyCode() {
    setError(undefined);
    const token = code.replace(/\s/g, '');
    if (!/^\d{6,10}$/.test(token) || !codeSentTo) return setError(t('auth.invalidCode'));
    setBusy(true);
    const { error: err } = await supabase.auth.verifyOtp({
      email: codeSentTo,
      token,
      type: 'email',
    });
    setBusy(false);
    if (err) setError(t('auth.invalidCode'));
  }

  async function demoSignIn() {
    setError(undefined);
    setNotice(undefined);
    setBusy(true);
    try {
      const res = await fetch('/api/demo-login', { method: 'POST' });
      if (!res.ok) throw new Error(String(res.status));
      const tokens = (await res.json()) as { access_token: string; refresh_token: string };
      const { error: err } = await supabase.auth.setSession(tokens);
      if (err) throw err;
    } catch {
      setError(t('auth.demoFailed'));
    } finally {
      setBusy(false);
    }
  }

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(undefined);
    setNotice(undefined);
    setCodeSentTo(undefined);
    setCode('');
  };

  const emailField = (
    <Field
      label={t('auth.emailLabel')}
      placeholder={t('auth.emailPlaceholder')}
      value={email}
      onChangeText={setEmail}
      autoCapitalize="none"
      autoComplete="email"
      keyboardType="email-address"
      textContentType="emailAddress"
    />
  );

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'center', gap: 20 }}
      >
        <View style={{ gap: 14 }}>
          <Wordmark brand={t('brand.name')} />
          <Text style={[type.h1, { fontSize: 40, lineHeight: 42, letterSpacing: -1.8 }]}>
            {t('brand.tagline')}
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
        ) : (
          <Card>
            {DEMO_LOGIN && (
              <>
                <Button
                  label={t('auth.demo')}
                  variant="lime"
                  onPress={() => void demoSignIn()}
                  loading={busy}
                />
                <Text style={type.secondary}>{t('auth.demoHint')}</Text>
                <Text style={[type.eyebrow, { textAlign: 'center' }]}>{t('auth.or')}</Text>
              </>
            )}
            <Segmented
              value={mode}
              onChange={switchMode}
              options={[
                { key: 'password', label: t('auth.modePassword') },
                { key: 'code', label: t('auth.modeCode') },
              ]}
            />
            {notice && <Notice tone="success">{notice}</Notice>}
            {mode === 'password' ? (
              <>
                {emailField}
                <Field
                  label={t('auth.passwordLabel')}
                  hint={signUp ? t('auth.passwordHint') : undefined}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoComplete={signUp ? 'new-password' : 'current-password'}
                  textContentType={signUp ? 'newPassword' : 'password'}
                  error={error}
                />
                <Button
                  label={signUp ? t('auth.signUp') : t('auth.signIn')}
                  onPress={() => void submitPassword()}
                  loading={busy}
                />
                <Button
                  label={signUp ? t('auth.toSignIn') : t('auth.toSignUp')}
                  variant="secondary"
                  onPress={() => {
                    setSignUp((v) => !v);
                    setError(undefined);
                  }}
                />
              </>
            ) : codeSentTo ? (
              <>
                <Text style={type.secondary}>{t('auth.sent', { email: codeSentTo })}</Text>
                <Field
                  label={t('auth.codeLabel')}
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={10}
                  error={error}
                />
                <Button label={t('auth.verify')} onPress={() => void verifyCode()} loading={busy} />
                <Button
                  label={t('auth.otherEmail')}
                  variant="secondary"
                  onPress={() => switchMode('code')}
                />
              </>
            ) : (
              <>
                {emailField}
                {error && <Notice tone="danger">{error}</Notice>}
                <Button label={t('auth.submit')} onPress={() => void sendCode()} loading={busy} />
              </>
            )}
          </Card>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}

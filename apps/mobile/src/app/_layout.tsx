import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AuthProvider, useAuth } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
  });

  return (
    <AuthProvider>
      <I18nProvider>
        <StatusBar style="dark" />
        <RootNavigator ready={fontsLoaded} />
      </I18nProvider>
    </AuthProvider>
  );
}

function RootNavigator({ ready }: { ready: boolean }) {
  const { loading, session, profile } = useAuth();
  const done = ready && !loading;

  useEffect(() => {
    if (done) void SplashScreen.hideAsync();
  }, [done]);

  if (!done) return null;

  const isStudent = Boolean(session && profile?.role === 'student');
  const onboarded = Boolean(profile?.nickname);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={isStudent && onboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="join" />
        <Stack.Screen
          name="quiz/[sessionId]"
          options={{ gestureEnabled: false, contentStyle: { backgroundColor: colors.night } }}
        />
        <Stack.Screen name="result/[sessionId]" />
      </Stack.Protected>
      <Stack.Protected guard={isStudent && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={!isStudent}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" />
    </Stack>
  );
}

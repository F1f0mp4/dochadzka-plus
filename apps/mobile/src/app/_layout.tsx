import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { AuthProvider, useAuth } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n';
import { registerPushToken, routeForNotification } from '@/lib/notifications';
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

  // Keep this device's push token registered while signed in with notifications on.
  const pushUser =
    session && profile?.role === 'student' && profile.notifications_enabled ? profile.id : null;
  useEffect(() => {
    if (pushUser) void registerPushToken(pushUser);
  }, [pushUser]);

  // Tapping a notification opens the matching screen (quiz started → Kvíz, below minimum → Dochádzka).
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (data: Record<string, unknown> | undefined) => {
      const route = routeForNotification(data);
      if (route) router.navigate(route);
    };
    void Notifications.getLastNotificationResponseAsync().then(
      (r) => r && open(r.notification.request.content.data),
    );
    const sub = Notifications.addNotificationResponseReceivedListener((r) =>
      open(r.notification.request.content.data),
    );
    return () => sub.remove();
  }, []);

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
        <Stack.Screen name="timetable" />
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

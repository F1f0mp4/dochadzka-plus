import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import type { TimetableLesson } from './student';
import { supabase } from './supabase';

const CHANNEL = 'default';
const REMINDER_MINUTES = 10;
const REMINDER_KIND = 'lesson_reminder';

// Show notifications that arrive while the app is open, too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function notificationsAllowed(): Promise<boolean> {
  const { granted } = await Notifications.getPermissionsAsync();
  return granted;
}

/** Asks for permission (S1 onboarding / S8 toggle). Returns whether notifications are allowed. */
export async function requestNotifications(channelName: string): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: channelName,
      importance: AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const { granted } = await Notifications.requestPermissionsAsync();
  return granted;
}

/**
 * Registers this device's Expo push token for server pushes (quiz started, attendance below the
 * minimum). Needs a physical device and an EAS project id (app.json → extra.eas.projectId); without
 * them the app still works and only local lesson reminders are used.
 */
export async function registerPushToken(userId: string): Promise<boolean> {
  if (!Device.isDevice || Platform.OS === 'web') return false;
  if (!(await notificationsAllowed())) return false;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return false;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.from('push_tokens').upsert({
      token,
      user_id: userId,
      platform: Platform.OS,
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}

/** Removes this device's token (logout, or notifications switched off). */
export async function unregisterPushToken(): Promise<void> {
  if (!Device.isDevice || Platform.OS === 'web') return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await supabase.from('push_tokens').delete().eq('token', token);
  } catch {
    // Not registered; nothing to remove.
  }
}

/**
 * Local "10 min before class" reminders for the coming lessons. Scheduled on the device, so they
 * work without a server or push token. Re-run whenever the timetable is loaded.
 */
export async function scheduleLessonReminders(
  lessons: TimetableLesson[],
  enabled: boolean,
  describe: (lesson: TimetableLesson) => { title: string; body: string },
) {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.kind === REMINDER_KIND)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if (!enabled || !(await notificationsAllowed())) return;

  const now = Date.now();
  for (const l of lessons) {
    const at = new Date(l.startsAt).getTime() - REMINDER_MINUTES * 60_000;
    if (at <= now + 5_000) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        ...describe(l),
        data: { kind: REMINDER_KIND, lessonId: l.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(at),
        channelId: CHANNEL,
      },
    });
  }
}

/** Removes the pending lesson reminders (logout, notifications switched off). */
export async function cancelLessonReminders() {
  await scheduleLessonReminders([], false, () => ({ title: '', body: '' }));
}

/** Where a tapped notification should take the student. */
export function routeForNotification(
  data: Record<string, unknown> | undefined,
): '/quiz' | '/attendance' | null {
  if (data?.kind === 'quiz_started') return '/quiz';
  if (data?.kind === 'attendance_low') return '/attendance';
  return null;
}

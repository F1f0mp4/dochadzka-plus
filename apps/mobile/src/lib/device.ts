import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';

const KEY = 'device-id';
let cached: string | null = null;

/**
 * Stable random id for this installation, used for the one-device-per-student rule.
 * Not a hardware identifier (privacy); reinstalling the app creates a new one.
 */
export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  let id = await AsyncStorage.getItem(KEY);
  if (!id) {
    id = randomUUID();
    await AsyncStorage.setItem(KEY, id);
  }
  cached = id;
  return id;
}

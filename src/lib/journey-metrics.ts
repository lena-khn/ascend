import AsyncStorage from '@react-native-async-storage/async-storage';

// Onboarding health, kept on this device only: when onboarding started and finished, and when the
// first mission was completed. Used to judge "time to first mission" without any tracking service.
const KEY = 'ascend-journey-metrics';
export type JourneyMetrics = { onboardingStartedAt?: number; onboardedAt?: number; firstMissionAt?: number; trainingSetAt?: number; faithSetAt?: number };

async function read(): Promise<JourneyMetrics> {
  try { return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}'); } catch { return {}; }
}
/** Record a moment once (later calls keep the first time). */
export async function markOnce(k: keyof JourneyMetrics) {
  const m = await read();
  if (m[k]) return;
  m[k] = Date.now();
  await AsyncStorage.setItem(KEY, JSON.stringify(m)).catch(() => {});
}
export const journeyMetrics = read;

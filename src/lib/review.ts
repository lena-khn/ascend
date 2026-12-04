// "Rate ASCEND": the system's own in-app rating dialog (Google Play / App Store), shown only at a
// happy moment (a 7-day streak, a level-up…) to someone who has really used the app. Rules are in
// src/lib/telemetry-core.ts. No pre-question like "Do you like the app?" first: store policies
// forbid steering who gets asked.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { track } from '@/lib/telemetry';
import { isHappyMoment, shouldAskForReview, type ReviewState } from '@/lib/telemetry-core';
import { useApp } from '@/store/app';

const KEY = 'ascend-review';

async function load(): Promise<ReviewState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as ReviewState;
  } catch { /* fall through */ }
  const st: ReviewState = { firstSeen: Date.now(), lastAsked: null, times: 0 };
  await AsyncStorage.setItem(KEY, JSON.stringify(st)).catch(() => {});
  return st;
}

let asking = false;
async function maybeAsk(reason: string) {
  if (asking || Platform.OS === 'web') return;
  asking = true;
  try {
    const st = await load();
    const checkIns = Object.values(useApp.getState().completions).reduce((a, l) => a + l.length, 0);
    if (!shouldAskForReview(st, checkIns, Date.now())) return;
    if (!(await StoreReview.hasAction()) || !(await StoreReview.isAvailableAsync())) return;
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...st, lastAsked: Date.now(), times: st.times + 1 }));
    track('review_prompt', { reason });
    await StoreReview.requestReview();
  } catch { /* never let this get in the way */ } finally { asking = false; }
}

/** Mounted once in the root layout: watches celebrations and asks after a big one has been seen. */
export function useReviewPrompt() {
  const current = useApp((s) => s.celebrations[0]);
  useEffect(() => { load().catch(() => {}); }, []); // remember the first day
  useEffect(() => {
    if (!current || !isHappyMoment(current as never)) return;
    const reason = current.type === 'streak' ? `streak_${(current as { days: number }).days}` : current.type;
    const t = setTimeout(() => { maybeAsk(reason); }, 3500); // after the celebration, not on top of it
    return () => clearTimeout(t);
  }, [current]);
}

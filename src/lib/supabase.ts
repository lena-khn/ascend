import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { withTimeouts } from '@/lib/net';

// The ONE Supabase client for the whole app (auth, database, storage, realtime). Never create
// another one. Setup per https://docs.expo.dev/guides/using-supabase (SDK 58):
//   * session persisted in AsyncStorage (localStorage on the web) and refreshed automatically,
//   * PKCE flow, so OAuth (Google) and email links return a one-time ?code= that only this
//     device can exchange (src/app/auth-callback.tsx does that; detectSessionInUrl stays off).
// Values come from .env (publishable key only — the service-role key never belongs in the app).
// Until a project is connected the app runs fully on-device and `supabase` is null.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: 'pkce' },
        // Time limits + retries: Android's networking otherwise waits forever (src/lib/net.ts).
        global: { fetch: withTimeouts((...args) => fetch(...args)) },
      })
    : null;

// On phones, refresh tokens only while the app is in the foreground (the browser handles this itself).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

export const backendConnected = supabase !== null;

/**
 * A private Realtime channel for one signed-in person's live updates. Public channels are turned
 * off on the server, so every subscription is private: the topic `rows:<user id>:<name>` is only
 * authorized for that user (see realtime_topic_allowed), and Postgres changes are still filtered
 * by row-level security.
 */
export function userChannel(uid: string, name: string) {
  // Every call gets its own channel. supabase-js hands back an existing channel when the topic is
  // already in use, and adding listeners to a channel that's already subscribed throws (this crashed
  // Community when two parts of it listened for notifications at once). The random ending keeps the
  // topic unique; the server still authorizes it because it starts with rows:<own user id>.
  return supabase!.channel(`rows:${uid}:${name}:${Math.random().toString(36).slice(2, 10)}`, { config: { private: true } });
}

// Premium popup: server config, the device's display history, the app-session clock and
// analytics. The rules themselves are in src/lib/promo-core.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';

import { billingEnabled } from '@/lib/billing';
import { TEST_PURCHASES } from '@/lib/flags';
import { DEFAULT_PROMO_CONFIG, isNewSession, parsePromoConfig, parsePromoState, type PromoConfig, type PromoState } from '@/lib/promo-core';
import { supabase } from '@/lib/supabase';

const CONFIG_KEY = 'ascend.promo.config.v1';
const STATE_KEY = 'ascend.promo.state.v1';

/**
 * How Premium can be bought here: 'play' = real Google Play Billing verified on our server,
 * 'test' = development build without billing (opens the Premium sheet, no money), null = can't be
 * bought on this build (iPhone has no in-app purchase yet, or billing isn't configured), so no popup.
 */
export function sellMode(): 'play' | 'test' | null {
  if (billingEnabled()) return 'play';
  if (TEST_PURCHASES) return 'test';
  return null;
}

/** Server config (public.remote_config 'premium_popup'), cached for offline starts; defaults if never fetched. */
export async function loadPromoConfig(): Promise<PromoConfig> {
  let cached: PromoConfig = DEFAULT_PROMO_CONFIG;
  try { const raw = await AsyncStorage.getItem(CONFIG_KEY); if (raw) cached = parsePromoConfig(JSON.parse(raw)); } catch { /* keep defaults */ }
  if (!supabase) return cached;
  try {
    const { data, error } = await supabase.from('remote_config').select('value').eq('key', 'premium_popup').maybeSingle();
    if (error || !data) return cached;
    AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(data.value)).catch(() => {});
    return parsePromoConfig(data.value);
  } catch {
    return cached; // offline
  }
}

export async function loadPromoState(): Promise<PromoState> {
  try { return parsePromoState(await AsyncStorage.getItem(STATE_KEY)); } catch { return parsePromoState(null); }
}

export function savePromoState(s: PromoState) {
  AsyncStorage.setItem(STATE_KEY, JSON.stringify(s)).catch(() => {});
}

// ---- App session -----------------------------------------------------------------------------
// Module state survives navigation, re-renders and remounts, so a popup can't repeat on refresh.
// A new session starts on a cold start or after `sessionGapMinutes` in the background.
let sessionId = Math.random().toString(36).slice(2, 12);
let shownThisSession = false;
let backgroundedAt: number | null = null;
const listeners = new Set<() => void>();

export const promoSession = {
  id: () => sessionId,
  shown: () => shownThisSession,
  markShown: () => { shownThisSession = true; },
  /** Call once; returns an unsubscribe. `onNewSession` runs when coming back starts a new session. */
  watch(cfg: () => PromoConfig, onNewSession: () => void) {
    listeners.add(onNewSession);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') backgroundedAt = Date.now();
      else if (st === 'active') {
        if (isNewSession(backgroundedAt, Date.now(), cfg())) {
          sessionId = Math.random().toString(36).slice(2, 12);
          shownThisSession = false;
          listeners.forEach((l) => l());
        }
        backgroundedAt = null;
      }
    });
    return () => { listeners.delete(onNewSession); sub.remove(); };
  },
};

// ---- Analytics -------------------------------------------------------------------------------
export type PromoEvent = 'impression' | 'dismiss' | 'upgrade_click' | 'subscribed' | 'restore_click' | 'restored' | 'purchase_cancelled' | 'purchase_failed';

/**
 * Record one popup event in public.premium_promo_events (insert-only, own rows). Fire and forget:
 * analytics never blocks or breaks the popup. 'subscribed' / 'restored' are only accepted by the
 * server when a verified entitlement exists, so test purchases are never counted.
 */
export function trackPromo(event: PromoEvent, extra: { mode?: PromoConfig['mode']; surface?: 'popup' | 'premium'; detail?: string } = {}) {
  if (!supabase) return;
  const platform = Platform.OS === 'android' || Platform.OS === 'ios' || Platform.OS === 'web' ? Platform.OS : null;
  Promise.resolve(
    supabase.from('premium_promo_events').insert({
      event, mode: extra.mode ?? null, surface: extra.surface ?? 'popup', detail: extra.detail?.slice(0, 200) ?? null, platform, session_id: sessionId,
    }),
  ).catch(() => {});
}

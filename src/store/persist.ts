import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

/**
 * Persisted storage that coalesces writes.
 *
 * zustand's default JSON storage serialises the whole saved state on every `set()`: one tap on a
 * habit check can trigger several sets (completion, XP, achievements, celebrations), and with a
 * year of history that is hundreds of KB of JSON per set on the JS thread. Here the latest value
 * is kept in memory and written once things settle (`delay`), never later than `maxWait` after the
 * first unsaved change, and always immediately when the app goes to the background or the page is
 * hidden, so nothing is lost when the OS suspends or closes the app.
 */
export function coalescedStorage<S>(delay = 400, maxWait = 2500): PersistStorage<S> {
  let pending: { name: string; value: StorageValue<S> } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let firstAt = 0;

  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    firstAt = 0;
    const p = pending;
    pending = null;
    if (!p) return Promise.resolve();
    return AsyncStorage.setItem(p.name, JSON.stringify(p.value)).catch(() => {});
  };

  AppState.addEventListener('change', (st) => { if (st !== 'active') flush(); });
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.addEventListener('pagehide', () => { flush(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  }

  return {
    getItem: async (name) => {
      if (pending?.name === name) return pending.value;
      const raw = await AsyncStorage.getItem(name);
      return raw ? (JSON.parse(raw) as StorageValue<S>) : null;
    },
    setItem: (name, value) => {
      pending = { name, value };
      const now = Date.now();
      if (!firstAt) firstAt = now;
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, Math.max(0, Math.min(delay, maxWait - (now - firstAt))));
    },
    removeItem: async (name) => {
      if (pending?.name === name) { pending = null; if (timer) clearTimeout(timer); timer = null; firstAt = 0; }
      await AsyncStorage.removeItem(name);
    },
  };
}

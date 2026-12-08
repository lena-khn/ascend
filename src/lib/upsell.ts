// Contextual Premium prompts (inline cards next to the feature they describe, never popups).
// Each prompt has an id; dismissing it hides it on this device for `days`. Nothing here ever blocks
// a Free feature: the prompt sits beside it and explains what Premium would add.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { track } from '@/lib/telemetry';
import { useApp } from '@/store/app';

const KEY = 'ascend.upsell.v1';
let cache: Record<string, number> | null = null;

async function load() {
  if (cache) return cache;
  try { cache = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as Record<string, number>; } catch { cache = {}; }
  return cache;
}

/**
 * Whether the contextual prompt `id` may show (Free user, not dismissed in the last `days`), and a
 * dismiss function. Starts hidden until the device history has loaded, so it never flickers in and out.
 */
export function useUpsell(id: string, days = 21) {
  const premium = useApp((s) => !!s.profile.premium);
  const [quiet, setQuiet] = useState<boolean | null>(null); // null until the device history loads
  useEffect(() => {
    let alive = true;
    load().then((c) => { if (alive) setQuiet(Date.now() < (c[id] ?? 0) + days * 86_400_000); });
    return () => { alive = false; };
  }, [id, days]);
  const visible = !premium && quiet === false;
  useEffect(() => { if (visible) track('upsell_view', { id }); }, [visible, id]);
  const dismiss = () => {
    const now = Date.now();
    cache = { ...(cache ?? {}), [id]: now };
    AsyncStorage.setItem(KEY, JSON.stringify(cache)).catch(() => {});
    setQuiet(true);
    track('upsell_dismiss', { id });
  };
  return { visible, dismiss };
}

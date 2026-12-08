// ASCEND Points and the Character Shop. The balance is computed on the server from verified progress
// and purchases (supabase/migrations/20261211000000_identity_points.sql); this file only reads it and
// asks the server to buy or to publish your look. Nothing here can create points.
import { useEffect, useState } from 'react';

import { cosmeticById } from '@/data/cosmetics';
import { supabase } from '@/lib/supabase';
import { track } from '@/lib/telemetry';

export type Points = { earned: number; spent: number; balance: number; xp_points: number; level_points: number; badge_points: number; premium: boolean };
export type Look = Partial<Record<'character' | 'effect' | 'background' | 'frame' | 'title' | 'animation', string>>;

/** How points are earned, in words (mirrors private.points_earned on the server). */
export const EARNING_RULES = [
  { icon: 'bolt', text: '1 point for every 10 verified XP — missions, habits, streak milestones, weekly challenges, goals' },
  { icon: 'chart', text: '20 points each time you reach a new level' },
  { icon: 'flag', text: '40 points for every community challenge you complete' },
] as const;

export async function fetchPoints(): Promise<Points> {
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc('points_status');
  if (error) throw new Error(error.message);
  return (data as Points[])[0];
}

export async function fetchOwned(): Promise<string[]> {
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.from('cosmetic_purchases').select('item_id');
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: { item_id: string }) => r.item_id);
}

/** Buy one item. Resolves with the new balance; the server refuses duplicates and overspending. */
export async function buy(id: string): Promise<number> {
  if (!supabase) throw new Error('You’re offline. Connect to unlock items.');
  const { data, error } = await supabase.rpc('shop_buy', { p_item: id });
  if (error) throw new Error(error.message);
  track('shop_buy', { item: id, kind: cosmeticById(id)?.kind ?? 'unknown' });
  return Number(data);
}

/** Show this look to others (validated by the server: you must own it). */
export async function publishLook(look: Look) {
  if (!supabase) return;
  const clean = Object.fromEntries(Object.entries(look).filter(([, v]) => !!v && !!cosmeticById(v)));
  const { error } = await supabase.rpc('set_look', { p_look: clean });
  if (error) throw new Error(error.message);
}

/** Balance + owned items for the signed-in person. `me` null = signed out (nothing loads). */
export function useWallet(me: string | null | undefined) {
  const [points, setPoints] = useState<Points | null>(null);
  const [owned, setOwned] = useState<string[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'signedOut' | { error: string }>(me ? 'loading' : 'signedOut');
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!me) return;
    let live = true;
    Promise.all([fetchPoints(), fetchOwned()]).then(
      ([p, o]) => { if (live) { setPoints(p); setOwned(o); setState('ready'); } },
      (e: Error) => { if (live) setState({ error: e.message === 'offline' ? 'You’re offline.' : e.message }); });
    return () => { live = false; };
  }, [me, n]);
  return { points, owned, state: me ? state : ('signedOut' as const), reload: () => setN((x) => x + 1), setOwned, setPoints };
}

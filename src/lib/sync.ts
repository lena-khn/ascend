import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';
import { BOSSES } from '@/data/bosses';
import { COSMETICS } from '@/data/cosmetics';
import { pathStats } from '@/data/paths';
import { levelFromXp } from '@/lib/xp';
import { rankOf, streak, totalXp, useApp } from '@/store/app';

// Cloud sync. The phone stays the source of truth (it works offline); when signed in we
//  1. back up the whole progress snapshot (private, RLS) a few seconds after changes,
//  2. restore it on a fresh install after sign-in,
//  3. mirror every XP event through award_xp(), so leaderboards use server-checked XP.

const SYNCED_KEY = 'ascend-synced-xp-refs';

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

/** The public part of the character: what other players may see on a player card. */
function publicCrest() {
  const s = useApp.getState();
  const rk = rankOf(s);
  const pick = (id: string) => COSMETICS.find((c) => c.id === id);
  const active = BOSSES.find((b) => s.bosses[b.id] && !s.bosses[b.id].wonAt);
  return {
    level: levelFromXp(totalXp(s)).level, rank: rk.index, rankName: rk.rank.name, streak: streak(s),
    title: pick(s.character.title)?.name, frame: pick(s.character.frame)?.value, achievements: Object.keys(s.achievements).length,
    paths: pathStats(s).filter((p) => !p.private && p.xp > 0).sort((a, b) => b.xp - a.xp).slice(0, 3).map((p) => ({ id: p.id, level: p.level })),
    challenge: active?.name,
  };
}

function snapshot() {
  // Transformation data (promise, proof, photos, letters, measurements, check-in answers) stays
  // on this device only and is never part of the cloud backup.
  const { celebrations: _c, promises: _p, proofs: _pr, photos: _ph, letters: _l, measurements: _m, daily: _d, ...rest } = useApp.getState();
  return JSON.parse(JSON.stringify(rest, (_k, v) => (typeof v === 'function' ? undefined : v)));
}

/** Restore cloud progress if this device has none yet. Returns true if restored. */
export async function restoreIfEmpty(userId: string): Promise<boolean> {
  if (!supabase) return false;
  const s = useApp.getState();
  if (s.profile.onboarded || s.habits.length) return false;
  const { data } = await supabase.from('user_snapshots').select('data').eq('user_id', userId).maybeSingle();
  if (!data?.data) return false;
  useApp.setState({ ...data.data, celebrations: [] });
  await AsyncStorage.setItem(SYNCED_KEY, JSON.stringify((data.data.xp ?? []).map((e: { ref?: string }) => e.ref).filter(Boolean)));
  return true;
}

async function pushXp() {
  if (!supabase) return;
  const synced = new Set<string>(JSON.parse((await AsyncStorage.getItem(SYNCED_KEY)) ?? '[]'));
  const today = new Date().toISOString().slice(0, 10);
  const pending = useApp.getState().xp.filter((e) => e.ref && !synced.has(e.ref) && e.date >= today.slice(0, 8) + '01');
  for (const e of pending.slice(0, 40)) {
    const { error } = await supabase.rpc('award_xp', { p_amount: e.amount, p_label: e.label.slice(0, 120), p_source: e.source, p_ref: e.ref });
    if (!error) synced.add(e.ref!);
  }
  await AsyncStorage.setItem(SYNCED_KEY, JSON.stringify([...synced]));
}

/** Starts background sync for a signed-in user. Returns a stop function. */
export function startSync(userId: string): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = async () => {
    const s = useApp.getState();
    await client.from('user_snapshots').upsert({ user_id: userId, data: snapshot(), updated_at: new Date().toISOString() });
    await client.from('profiles').upsert({ id: userId, name: s.profile.name, private_profile: s.profile.privateProfile, crest: publicCrest(), last_active: new Date().toISOString() });
    await pushXp();
  };
  const unsub = useApp.subscribe(() => { if (timer) clearTimeout(timer); timer = setTimeout(flush, 4000); });
  flush();
  return () => { unsub(); if (timer) clearTimeout(timer); };
}

/** Weekly leaderboard from server-checked XP. Null when not connected. */
export async function fetchWeeklyBoard(): Promise<{ id: string; name: string; xp: number }[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('weekly_leaderboard').select('id,name,xp').order('xp', { ascending: false }).limit(50);
  return error ? null : data;
}

export type ChatMessage = { id: number; user_id: string; body: string; created_at: string; channel: string };

export async function fetchMessages(community: string, channel: string): Promise<ChatMessage[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('community_messages').select('id,user_id,body,created_at,channel').eq('community_id', community).eq('channel', channel).order('created_at', { ascending: true }).limit(100);
  return error ? null : data;
}

export async function sendMessage(community: string, channel: string, body: string, userId: string) {
  if (!supabase) return false;
  const { error } = await supabase.from('community_messages').insert({ community_id: community, channel, body, user_id: userId });
  return !error;
}

export async function reportMessage(messageId: number, reporterId: string, reason: string) {
  if (!supabase) return;
  await supabase.from('reports').insert({ message_id: messageId, reporter_id: reporterId, reason });
}

export function subscribeMessages(community: string, onInsert: (m: ChatMessage) => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const ch = client.channel(`room-${community}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'community_messages', filter: `community_id=eq.${community}` }, (p) => onInsert(p.new as ChatMessage)).subscribe();
  return () => { client.removeChannel(ch); };
}

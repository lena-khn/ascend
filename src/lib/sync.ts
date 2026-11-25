import AsyncStorage from '@react-native-async-storage/async-storage';

import { backupMode, sealForUpload } from '@/lib/backup';
import { openSnapshot, type SealedSnapshot } from '@/lib/backup-core';
import { pullQuit, pushQuit } from '@/lib/quit-sync';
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

// Shared auth state lives in src/lib/session.tsx; kept here as a re-export for existing imports.
export { useSession } from '@/lib/session';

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

export function snapshot(opts: { encrypted?: boolean } = {}) {
  // Transformation data (promise, proof, photos, letters, measurements, check-in answers) stays
  // on this device only and is never part of the cloud backup. Break Bad Habits records are
  // sensitive too: they are only backed up inside an end-to-end encrypted backup, which the
  // server cannot read, and never in a plain one. Quit Counter data follows the same rule (its timers
  // and milestones have their own owner-only tables: src/lib/quit-sync.ts).
  const { celebrations: _c, promises: _p, proofs: _pr, photos: _ph, letters: _l, measurements: _m, daily: _d, breaks, quit, ...rest } = useApp.getState();
  return JSON.parse(JSON.stringify(opts.encrypted ? { ...rest, breaks, quit } : rest, (_k, v) => (typeof v === 'function' ? undefined : v)));
}

const hasLocalProgress = () => { const s = useApp.getState(); return s.profile.onboarded || s.habits.length > 0; };

/** Put a restored snapshot into the app. */
export async function applySnapshot(data: Record<string, unknown> & { xp?: { ref?: string }[] }) {
  useApp.setState({ ...data, celebrations: [] } as never);
  await AsyncStorage.setItem(SYNCED_KEY, JSON.stringify((data.xp ?? []).map((e) => e.ref).filter(Boolean)));
}

const restoring = new Map<string, Promise<'restored' | 'none' | 'locked'>>();
/** restoreIfEmpty, run at most once per account per app start (layout and sign-in screens share it). */
export function restoreOnce(userId: string) {
  if (!restoring.has(userId)) restoring.set(userId, restoreIfEmpty(userId).catch(() => 'none' as const));
  return restoring.get(userId)!;
}

/**
 * Restore cloud progress if this device has none yet.
 * 'locked' = the backup is end-to-end encrypted and this device needs the passphrase first.
 */
export async function restoreIfEmpty(userId: string): Promise<'restored' | 'none' | 'locked'> {
  if (!supabase) return 'none';
  const mode = await backupMode(userId).catch(() => null);
  if (hasLocalProgress()) return mode?.kind === 'locked' ? 'locked' : 'none';
  const { data } = await supabase.from('user_snapshots').select('data, enc').eq('user_id', userId).maybeSingle();
  if (data?.enc) {
    if (mode?.kind !== 'encrypted') return 'locked';
    await applySnapshot(openSnapshot(mode.key, userId, data.enc as SealedSnapshot));
    return 'restored';
  }
  if (!data?.data) return 'none';
  await applySnapshot(data.data);
  return 'restored';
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
    if (hasLocalProgress()) {
      // Never overwrite the backup with an empty device, and never replace an encrypted backup
      // from a device that hasn't been unlocked (sealForUpload returns null then).
      const encrypted = (await backupMode(userId).catch(() => null))?.kind === 'encrypted';
      const body = await sealForUpload(userId, snapshot({ encrypted })).catch(() => null);
      if (body) await client.from('user_snapshots').upsert({ user_id: userId, ...body, updated_at: new Date().toISOString() });
      // The row always exists (created at sign-up / by ensure_profile), so this is a plain update of your own
      // public card. Presence comes from heartbeat().
      await client.from('profiles').update({ name: s.profile.name, private_profile: s.profile.privateProfile, crest: publicCrest() }).eq('id', userId);
    }
    await pushXp();
    await pushQuit(client, userId).catch(() => {});
  };
  const unsub = useApp.subscribe(() => { if (timer) clearTimeout(timer); timer = setTimeout(flush, 4000); });
  pullQuit(client, userId).catch(() => {}).finally(flush);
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

export async function reportMessage(messageId: number, _reporterId: string, reason: string) {
  if (!supabase) return;
  await supabase.rpc('report_content', { p_kind: 'room_message', p_ref: messageId, p_user: null, p_reason: reason, p_content: null });
}

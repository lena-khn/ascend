import AsyncStorage from '@react-native-async-storage/async-storage';

import { backupMode, sealForUpload } from '@/lib/backup';
import { openSnapshot, type SealedSnapshot } from '@/lib/backup-core';
import type { Cloud } from '@/lib/claim-core';
import { claimLocal, ownsLocal, SYNCED_KEY } from '@/lib/local-owner';
import { pullQuit, pushQuit, resetQuitSync } from '@/lib/quit-sync';
import { supabase } from '@/lib/supabase';
import { BOSSES } from '@/data/bosses';
import { COSMETICS } from '@/data/cosmetics';
import { pathStats } from '@/data/paths';
import { removeTestData } from '@/lib/test-data';
import { levelFromXp } from '@/lib/xp';
import { rankOf, streak, totalXp, useApp } from '@/store/app';

// Cloud sync. The phone stays the source of truth (it works offline); when signed in we
//  1. back up the whole progress snapshot (private, RLS) a few seconds after changes,
//  2. restore it on a fresh install after sign-in,
//  3. mirror every XP event through award_xp(), so leaderboards use server-checked XP.

// XP that stays personal: it counts toward your own level on the phone (and is inside your private,
// optionally end-to-end encrypted backup) but is never mirrored to the server's public XP ledger, so
// it can't reach rankings, leagues, guilds or challenges. Self-control and urge XP come from Break Bad
// Habits / Quit Counter recovery work, which must stay private. ('quit' has its own private ledger.)
export const PRIVATE_XP_SOURCES = new Set(['self-control', 'urge']);
/** Server answers that will never change for the same request: don't let them block newer XP. */
const PERMANENT = /bad source|bad ref/i;
const REJECTED_KEY = (uid: string) => `ascend-xp-rejected:${uid}`;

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
export async function applySnapshot(userId: string, saved: Record<string, unknown> & { xp?: { ref?: string }[] }) {
  const data = removeTestData(saved);
  useApp.setState({ ...data, celebrations: [] } as never);
  await AsyncStorage.setItem(SYNCED_KEY(userId), JSON.stringify((data.xp ?? []).map((e) => e.ref).filter(Boolean)));
}

/** The account's backup. Throws when it can't be read: "no answer" must never be taken for "no backup". */
async function readCloud(userId: string): Promise<Cloud> {
  const mode = await backupMode(userId);
  const { data, error } = await supabase!.from('user_snapshots').select('data, enc').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (data?.enc) return mode.kind === 'encrypted' ? { kind: 'progress', data: openSnapshot(mode.key, userId, data.enc as SealedSnapshot) as Record<string, unknown> } : { kind: 'locked' };
  return data?.data ? { kind: 'progress', data: data.data } : { kind: 'none' };
}

type Restored = 'restored' | 'none' | 'locked';
const restoring = new Map<string, Promise<Restored>>();
/** Accounts whose backup couldn't be read yet: nothing is uploaded for them, and sync tries again. */
const unread = new Set<string>();
/** Claim + restore, at most once per account per app start (layout and sign-in screens share it). */
export function restoreOnce(userId: string) {
  if (!restoring.has(userId)) {
    const run = restore(userId).then((r) => { unread.delete(userId); return r; }, (): Restored => {
      if (restoring.get(userId) === run) { restoring.delete(userId); unread.add(userId); } // not after a log-out
      return 'none';
    });
    restoring.set(userId, run);
  }
  return restoring.get(userId)!;
}

/** After logging out: the next sign-in (even the same account) checks ownership and restores again. */
export function forgetSession() {
  restoring.clear();
  unread.clear();
  resetQuitSync();
}

/**
 * Make sure the progress on this phone is this account's (src/lib/local-owner.ts), then bring back the
 * cloud progress if the phone has none.
 * 'locked' = the backup is end-to-end encrypted and this device needs the passphrase first.
 */
async function restore(userId: string): Promise<Restored> {
  if (!supabase) return 'none';
  let read: Promise<Cloud> | null = null;
  const cloudOnce = () => (read ??= readCloud(userId));
  await claimLocal(userId, cloudOnce);
  if (hasLocalProgress()) return (await backupMode(userId).catch(() => null))?.kind === 'locked' ? 'locked' : 'none';
  const cloud = await cloudOnce();
  if (cloud.kind !== 'progress') return cloud.kind;
  await applySnapshot(userId, cloud.data);
  return 'restored';
}

/** XP label as the server stores it: private habits never name themselves there. */
function serverLabel(e: { label: string; ref?: string }) {
  const id = /^(habit|streak):([^:]+):/.exec(e.ref ?? '')?.[2];
  const h = id ? useApp.getState().habits.find((x) => x.id === id) : undefined;
  if (h && (h.private || h.kind === 'break')) return e.ref!.startsWith('streak:') ? 'Streak milestone' : 'Habit';
  return e.label.slice(0, 120);
}

async function pushXp(userId: string) {
  if (!supabase) return;
  const synced = new Set<string>(JSON.parse((await AsyncStorage.getItem(SYNCED_KEY(userId))) ?? '[]'));
  // Refs the server refused for good, with the day they were last tried: retried once a day (a newer
  // server may accept them), and always after everything else, so they can never hold up newer XP.
  const rejected: Record<string, string> = JSON.parse((await AsyncStorage.getItem(REJECTED_KEY(userId))) ?? '{}');
  const today = new Date().toISOString().slice(0, 10);
  // Corrections and undos first: an XP event that was mirrored but no longer exists on the phone was
  // taken back there, so take it back on the server too (revoke_xp: owner only, today only). It also
  // leaves the synced list, so completing the habit again is mirrored again instead of skipped.
  // Done before new awards, so an undo followed by a redo (even offline) ends up correct on both sides.
  const local = new Set(useApp.getState().xp.map((e) => e.ref).filter(Boolean));
  for (const ref of [...synced].filter((r) => !local.has(r)).slice(0, 40)) {
    if (!ownsLocal(userId)) break;
    const { error } = await supabase.rpc('revoke_xp', { p_ref: ref });
    if (!error) synced.delete(ref);
  }
  const pending = useApp.getState().xp
    .filter((e) => e.ref && !synced.has(e.ref) && !PRIVATE_XP_SOURCES.has(e.source) && e.date >= today.slice(0, 8) + '01' && rejected[e.ref] !== today)
    .sort((a, b) => Number(!!rejected[a.ref!]) - Number(!!rejected[b.ref!]));
  for (const e of pending.slice(0, 40)) {
    if (!ownsLocal(userId)) break; // logged out / switched account mid-way
    const { error } = await supabase.rpc('award_xp', { p_amount: e.amount, p_label: serverLabel(e), p_source: e.source, p_ref: e.ref });
    if (!error) { synced.add(e.ref!); delete rejected[e.ref!]; }
    else if (PERMANENT.test(error.message)) rejected[e.ref!] = today;
  }
  await AsyncStorage.setItem(SYNCED_KEY(userId), JSON.stringify([...synced]));
  await AsyncStorage.setItem(REJECTED_KEY(userId), JSON.stringify(rejected));
}

/** The character look others see (validated by the server: you must own point items, Premium needs Premium). */
function publicLook(dropPremium = false) {
  const c = useApp.getState().character;
  const slots = { character: c.character ?? 'char-kael', effect: c.effect, background: c.background, frame: c.frame, title: c.title, animation: c.animation ?? 'anim-breath' };
  return Object.fromEntries(Object.entries(slots).filter(([, id]) => { const x = COSMETICS.find((k) => k.id === id); return x && !(dropPremium && x.unlock.by === 'premium'); }));
}

/** Starts background sync for a signed-in user. Returns a stop function. */
export function startSync(userId: string): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastLook = '';
  const flush = async () => {
    // Never upload progress that isn't this account's (another account's, or a logged-out phone).
    if (unread.has(userId)) await restoreOnce(userId);
    if (!ownsLocal(userId) || unread.has(userId)) return;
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
      // Your public look, only when it changed. If the server refuses an item (Premium ended), show the rest.
      const look = JSON.stringify(publicLook());
      if (look !== lastLook) {
        const { error } = await client.rpc('set_look', { p_look: JSON.parse(look) });
        if (!error) lastLook = look;
        else if (!(await client.rpc('set_look', { p_look: publicLook(true) })).error) lastLook = look;
      }
    }
    await pushXp(userId);
    if (ownsLocal(userId)) await pushQuit(client, userId).catch(() => {});
  };
  const unsub = useApp.subscribe(() => { if (timer) clearTimeout(timer); timer = setTimeout(flush, 4000); });
  pullQuit(client, userId).catch(() => {}).finally(flush);
  syncNow = async () => { if (timer) clearTimeout(timer); timer = null; await flush(); };
  return () => { unsub(); if (timer) clearTimeout(timer); syncNow = null; };
}

let syncNow: (() => Promise<void>) | null = null;
/** Upload pending changes right away (used just before logging out). Resolves even when offline. */
export async function flushSync() {
  await syncNow?.().catch(() => {});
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

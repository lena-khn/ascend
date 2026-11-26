// Quit Counter cloud copy (tables in supabase/migrations/20261204000000_quit_counter.sql).
//
// The phone is the source of truth. When signed in and the cloud copy is on (default), timers,
// earlier periods and reached milestones are mirrored to tables only the owner can read (RLS).
// Notes, reflections, triggers and the "why" never leave the phone in plain form: they are only part
// of an end-to-end encrypted backup (src/lib/sync.ts). Milestones are insert-only on the server with
// a unique key per timer, so a milestone can never be recorded twice there either.
import type { SupabaseClient } from '@supabase/supabase-js';

import { MAX_CUSTOM_HOURS, newTimer, type QuitState, type QuitTimer } from '@/lib/quit-core';
import { useApp } from '@/store/app';

const iso = (ms: number) => new Date(ms).toISOString();
let lastSent = '';
// Never push before the server copy was checked: an empty new phone must not delete the cloud timers.
let checked = '';

/** Logged out: the next account starts from a fresh check of its own server copy. */
export function resetQuitSync() { lastSent = ''; checked = ''; }

/** What the server keeps about a timer: numbers and units, never free-text notes. */
function row(t: QuitTimer) {
  return {
    id: t.id, category: t.category, title: t.title.slice(0, 80), goal: t.goal, started_at: iso(t.startedAt), created_at: iso(t.createdAt),
    archived_at: t.archivedAt ? iso(t.archivedAt) : null,
    data: { limit: t.limit ?? null, money: t.money ?? null, usage: t.usage ?? null, custom: t.customMilestones, xpFrom: t.xpFrom },
  };
}

/** Mirror local quit timers to the server. Cheap when nothing changed. */
export async function pushQuit(client: SupabaseClient, userId: string) {
  if (checked !== userId) { await pullQuit(client, userId); if (checked !== userId) return; }
  const st: QuitState = useApp.getState().quit;
  if (!st.cloud) {
    if (lastSent !== 'off') { const { error } = await client.rpc('quit_wipe'); if (!error) lastSent = 'off'; }
    return;
  }
  const key = JSON.stringify(st.timers.map((t) => [t.id, t.startedAt, t.title, t.goal, t.archivedAt, t.limit, t.money, t.usage, t.customMilestones, t.periods.length, Object.keys(t.milestones).length]));
  if (key === lastSent) return;
  const { data: remote, error: readErr } = await client.from('quit_timers').select('id').eq('user_id', userId);
  if (readErr) return;
  const local = new Set(st.timers.map((t) => t.id));
  const gone = (remote ?? []).map((r) => r.id as string).filter((id) => !local.has(id));
  if (gone.length) await client.from('quit_timers').delete().eq('user_id', userId).in('id', gone);
  if (st.timers.length) {
    const { error } = await client.from('quit_timers').upsert(st.timers.map((t) => ({ user_id: userId, ...row(t) })), { onConflict: 'user_id,id' });
    if (error) return;
    const periods = st.timers.flatMap((t) => t.periods.map((p) => ({ user_id: userId, timer_id: t.id, started_at: iso(p.start), ended_at: iso(p.end) })));
    if (periods.length) await client.from('quit_periods').upsert(periods, { onConflict: 'user_id,timer_id,started_at', ignoreDuplicates: true });
    const ms = st.timers.flatMap((t) => Object.entries(t.milestones).map(([h, at]) => ({ user_id: userId, timer_id: t.id, hours: Number(h), achieved_at: iso(at) })));
    if (ms.length) await client.from('quit_milestones').upsert(ms, { onConflict: 'user_id,timer_id,hours', ignoreDuplicates: true });
  }
  lastSent = key;
}

/** On a fresh install: bring timers back from the server if this phone has none. */
export async function pullQuit(client: SupabaseClient, userId: string) {
  const st = useApp.getState().quit;
  if (st.timers.length || !st.cloud) { checked = userId; return; }
  const [{ data: timers }, { data: periods }, { data: ms }] = await Promise.all([
    client.from('quit_timers').select('*').eq('user_id', userId),
    client.from('quit_periods').select('*').eq('user_id', userId),
    client.from('quit_milestones').select('*').eq('user_id', userId),
  ]);
  if (!timers) return; // offline or failed: try again next app start, push nothing meanwhile
  checked = userId;
  if (!timers.length || useApp.getState().quit.timers.length) return;
  const now = Date.now();
  const restored = timers.map((r) => {
    const data = (r.data ?? {}) as { limit?: QuitTimer['limit']; money?: QuitTimer['money']; usage?: QuitTimer['usage']; custom?: number[]; xpFrom?: number };
    const t = newTimer({ id: r.id, category: r.category, title: r.title, goal: r.goal, startedAt: Date.parse(r.started_at), now, limit: data.limit ?? undefined, money: data.money ?? undefined, usage: data.usage ?? undefined, customMilestones: (data.custom ?? []).filter((h) => h > 0 && h <= MAX_CUSTOM_HOURS) });
    const mine = (ms ?? []).filter((m) => m.timer_id === r.id);
    return {
      ...t,
      createdAt: Date.parse(r.created_at),
      xpFrom: data.xpFrom ?? Date.parse(r.created_at),
      archivedAt: r.archived_at ? Date.parse(r.archived_at) : undefined,
      periods: (periods ?? []).filter((p) => p.timer_id === r.id).map((p) => ({ start: Date.parse(p.started_at), end: Date.parse(p.ended_at) })).sort((a, b) => a.start - b.start),
      milestones: Object.fromEntries(mine.map((m) => [String(m.hours), Date.parse(m.achieved_at)])),
      seen: mine.map((m) => m.hours as number), // already celebrated on the other phone
    } satisfies QuitTimer;
  });
  useApp.setState((s) => ({ quit: { ...s.quit, timers: restored } }));
}

import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

// Multiplayer data. Everything comes from the server (real players only) and goes through
// functions that enforce privacy, blocks and the XP rules. Nothing here is sample data.

export type Crest = { streak?: number; level?: number; rank?: number; rankName?: string; title?: string; frame?: string; achievements?: number; paths?: { id: string; level: number }[]; challenge?: string };
export type LeagueId = 'rookie' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master' | 'legend';
export type BoardRow = { user_id: string; name: string; username: string | null; country: string | null; crest: Crest; league: LeagueId; xp: number; place: number };
export type GuildRow = { guild_id: string; name: string; emblem: string; color: string; members: number; season_xp: number; level: number; place: number };
export type PlayerCard = { id: string; name: string; username: string | null; country: string | null; bio: string; crest: Crest; league: LeagueId; guild_id: string | null; guild_name: string | null; is_friend: boolean; friend_status: 'friends' | 'sent' | 'received' | null; partner: boolean; following: boolean; season_xp: number | null; last_active: string | null };
export type Friend = { id: string; name: string; crest: Crest; status: 'pending' | 'accepted'; incoming: boolean; partner: boolean; week_xp: number; last_active: string | null };
export type Activity = { id: number; user_id: string; kind: string; body: string; data: Record<string, unknown>; created_at: string; name?: string; reactions: { emoji: string; user_id: string }[]; comments: number };
export type InboxRow = { conversation_id: string; is_group: boolean; name: string | null; other_id: string | null; other_name: string | null; status: 'active' | 'request'; last_body: string | null; last_at: string | null; unread: number };
export type DM = { id: number; conversation_id: string; sender_id: string; kind: 'text' | 'achievement' | 'challenge' | 'progress'; body: string; data: Record<string, unknown>; created_at: string };
export type EventRow = { id: string; title: string; description: string; rules: string[]; starts: string; ends: string; kind: 'solo' | 'guild'; reward: string };

export const online = () => !!supabase;

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// ---- Leagues --------------------------------------------------------------------------
export const LEAGUES: { id: LeagueId; name: string; color: string; min: number }[] = [
  { id: 'rookie', name: 'Rookie', color: '#8A8A8A', min: 0 },
  { id: 'bronze', name: 'Bronze', color: '#A8703F', min: 500 },
  { id: 'silver', name: 'Silver', color: '#C0C6CE', min: 1500 },
  { id: 'gold', name: 'Gold', color: '#C49A35', min: 3500 },
  { id: 'platinum', name: 'Platinum', color: '#8FCFC7', min: 7000 },
  { id: 'diamond', name: 'Diamond', color: '#A9C3DD', min: 12000 },
  { id: 'master', name: 'Master', color: '#B9A6E0', min: 20000 },
  { id: 'legend', name: 'Legend', color: '#FFFFFF', min: 32000 },
];
export const leagueById = (id?: string | null) => LEAGUES.find((l) => l.id === id) ?? LEAGUES[0];

/** The current season (calendar month, UTC): name, days left. */
export function season(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const left = end.getTime() - now.getTime();
  const name = start.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return { name, start: start.toISOString().slice(0, 10), daysLeft: Math.floor(left / 86_400_000), hoursLeft: Math.floor((left % 86_400_000) / 3_600_000) };
}

// ---- Rankings -------------------------------------------------------------------------
export const fetchBoard = (scope: string, period: string, limit = 100) => rpc<BoardRow[]>('leaderboard', { p_scope: scope, p_period: period, p_limit: limit });
export const fetchMyPlace = async (scope: string, period: string) => (await rpc<{ place: number; players: number; xp: number }[]>('my_place', { p_scope: scope, p_period: period }))[0] ?? null;
export const fetchMyLeague = (uid: string) => rpc<LeagueId>('league_of', { uid });
export const fetchLastSeason = async () => (await rpc<{ season: string; league: LeagueId; xp: number; place: number; players: number; next_league: LeagueId }[]>('my_last_season'))[0] ?? null;
export const fetchGuildBoard = () => rpc<GuildRow[]>('guild_board', { p_limit: 50 });

// ---- Players and friends -----------------------------------------------------------------
export const fetchPlayer = async (id: string) => (await rpc<PlayerCard[]>('player_card', { target: id }))[0] ?? null;
export const fetchFriends = () => rpc<Friend[]>('my_friends');
export const findPlayers = (q: string) => rpc<{ id: string; name: string; username: string | null; crest: Crest }[]>('find_players', { q });
export const addFriend = (id: string) => rpc<string>('friend_request', { target: id });
export const respondFriend = (id: string, accept: boolean) => rpc('friend_respond', { other: id, accept });
export const setPartner = (id: string, on: boolean) => rpc('friend_set_partner', { other: id, on_off: on });
export const blockPlayer = (id: string) => rpc('block_player', { target: id });
export async function follow(me: string, id: string, on: boolean) {
  if (!supabase) return;
  if (on) await supabase.from('follows').insert({ follower: me, followee: id });
  else await supabase.from('follows').delete().eq('follower', me).eq('followee', id);
}
export async function reportPlayer(me: string, id: string, reason: string, extra: { dm_message_id?: number; activity_id?: number } = {}) {
  if (!supabase) return;
  await supabase.from('reports').insert({ reporter_id: me, reported_user: id, reason, ...extra });
}

// ---- Guilds -------------------------------------------------------------------------------
export const createGuild = (name: string, emblem: string, color: string, description: string, open: boolean) =>
  rpc<string>('guild_create', { p_name: name, p_emblem: emblem, p_color: color, p_description: description, p_open: open });
export const joinGuild = (id: string) => rpc('guild_join', { g: id });
export const leaveGuild = () => rpc('guild_leave');
export const inviteToGuild = (id: string) => rpc('guild_invite', { target: id });
export async function fetchGuild(id: string) {
  if (!supabase) return null;
  const [{ data: g }, { data: members }, { data: goals }] = await Promise.all([
    supabase.from('guilds').select('*').eq('id', id).maybeSingle(),
    supabase.from('guild_members').select('user_id, role, joined_at').eq('guild_id', id),
    supabase.from('guild_goals').select('*').eq('guild_id', id).order('created_at', { ascending: false }),
  ]);
  if (!g) return null;
  const ids = (members ?? []).map((m) => m.user_id);
  const { data: names } = ids.length ? await supabase.from('profiles').select('id, name, crest').in('id', ids) : { data: [] };
  return { guild: g as { id: string; name: string; emblem: string; color: string; description: string; leader: string; open: boolean; created_at: string }, members: (members ?? []).map((m) => ({ ...m, name: names?.find((n) => n.id === m.user_id)?.name ?? 'Player', crest: (names?.find((n) => n.id === m.user_id)?.crest ?? {}) as Crest })), goals: (goals ?? []) as { id: number; title: string; target_xp: number; season: string }[] };
}
export async function addGuildGoal(guildId: string, me: string, title: string, target: number) {
  if (!supabase) return false;
  const { error } = await supabase.from('guild_goals').insert({ guild_id: guildId, created_by: me, title, target_xp: target });
  return !error;
}

// ---- Activity feed --------------------------------------------------------------------------
export const postActivity = (kind: string, body: string, data: Record<string, unknown> = {}, visibility: 'public' | 'friends' = 'friends') =>
  rpc<number | null>('post_activity', { p_kind: kind, p_body: body, p_data: data, p_visibility: visibility });
export async function fetchFeed(limit = 40): Promise<Activity[]> {
  if (!supabase) return [];
  const { data } = await supabase.from('activity').select('id, user_id, kind, body, data, created_at, activity_reactions(emoji, user_id), activity_comments(count)').order('created_at', { ascending: false }).limit(limit);
  const rows = (data ?? []) as unknown as (Omit<Activity, 'reactions' | 'comments'> & { activity_reactions: { emoji: string; user_id: string }[]; activity_comments: { count: number }[] })[];
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const { data: names } = ids.length ? await supabase.from('profiles').select('id, name').in('id', ids) : { data: [] };
  return rows.map((r) => ({ ...r, name: names?.find((n) => n.id === r.user_id)?.name || 'Player', reactions: r.activity_reactions ?? [], comments: r.activity_comments?.[0]?.count ?? 0 }));
}
export async function react(me: string, activityId: number, emoji: string | null) {
  if (!supabase) return;
  if (emoji) await supabase.from('activity_reactions').upsert({ activity_id: activityId, user_id: me, emoji });
  else await supabase.from('activity_reactions').delete().eq('activity_id', activityId).eq('user_id', me);
}
export async function fetchComments(activityId: number) {
  if (!supabase) return [];
  const { data } = await supabase.from('activity_comments').select('id, user_id, body, created_at').eq('activity_id', activityId).order('created_at');
  const ids = [...new Set((data ?? []).map((c) => c.user_id))];
  const { data: names } = ids.length ? await supabase.from('profiles').select('id, name').in('id', ids) : { data: [] };
  return (data ?? []).map((c) => ({ ...c, name: names?.find((n) => n.id === c.user_id)?.name || 'Player' }));
}
export async function addComment(me: string, activityId: number, body: string) {
  if (!supabase) return false;
  const { error } = await supabase.from('activity_comments').insert({ activity_id: activityId, user_id: me, body });
  return !error;
}

// ---- Servers ----------------------------------------------------------------------------------
export const fetchServerStats = () => rpc<{ server_id: string; members: number; active: number; messages_today: number }[]>('server_stats');
export async function myServers(me: string) {
  if (!supabase) return [];
  const { data } = await supabase.from('server_members').select('server_id').eq('user_id', me);
  return (data ?? []).map((r) => r.server_id as string);
}
export async function setServer(me: string, id: string, join: boolean) {
  if (!supabase) return;
  if (join) await supabase.from('server_members').upsert({ server_id: id, user_id: me });
  else await supabase.from('server_members').delete().eq('server_id', id).eq('user_id', me);
}

// ---- Events ---------------------------------------------------------------------------------------
export async function fetchEvents() {
  if (!supabase) return { events: [] as EventRow[], counts: {} as Record<string, number> };
  const [{ data }, counts] = await Promise.all([supabase.from('events').select('*').order('starts'), rpc<{ event_id: string; participants: number }[]>('event_counts')]);
  return { events: (data ?? []) as EventRow[], counts: Object.fromEntries(counts.map((c) => [c.event_id, c.participants])) };
}
export const fetchEventBoard = (id: string) => rpc<{ user_id: string; name: string; guild_id: string | null; xp: number; place: number; participants: number }[]>('event_board', { p_event: id });
export async function joinEvent(me: string, id: string, join: boolean) {
  if (!supabase) return;
  if (join) await supabase.from('event_participants').upsert({ event_id: id, user_id: me });
  else await supabase.from('event_participants').delete().eq('event_id', id).eq('user_id', me);
}
export async function myEvents(me: string) {
  if (!supabase) return [];
  const { data } = await supabase.from('event_participants').select('event_id').eq('user_id', me);
  return (data ?? []).map((r) => r.event_id as string);
}

// ---- Direct messages ---------------------------------------------------------------------------------
export const fetchInbox = () => rpc<InboxRow[]>('dm_inbox');
export const startDm = (id: string) => rpc<string>('dm_start', { target: id });
export const startGroup = (name: string, members: string[]) => rpc<string>('dm_group', { p_name: name, members });
export async function fetchDms(conversation: string): Promise<DM[]> {
  if (!supabase) return [];
  const { data } = await supabase.from('direct_messages').select('*').eq('conversation_id', conversation).order('created_at').limit(200);
  return (data ?? []) as DM[];
}
export async function sendDm(me: string, conversation: string, body: string, kind: DM['kind'] = 'text', data: Record<string, unknown> = {}) {
  if (!supabase) return false;
  const { error } = await supabase.from('direct_messages').insert({ conversation_id: conversation, sender_id: me, body, kind, data });
  return !error;
}
export async function markRead(me: string, conversation: string, accept = false) {
  if (!supabase) return;
  await supabase.from('conversation_members').update({ last_read: new Date().toISOString(), ...(accept ? { status: 'active' } : {}) }).eq('conversation_id', conversation).eq('user_id', me);
}
export async function leaveConversation(me: string, conversation: string) {
  if (!supabase) return;
  await supabase.from('conversation_members').delete().eq('conversation_id', conversation).eq('user_id', me);
}
export function subscribeDms(conversation: string, onInsert: (m: DM) => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const ch = client.channel(`dm-${conversation}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `conversation_id=eq.${conversation}` }, (p) => onInsert(p.new as DM)).subscribe();
  return () => { client.removeChannel(ch); };
}

/** Small hook: load async data, with loading/error and a reload function. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    fn().then((d) => { if (live) setState({ data: d, error: null, loading: false }); })
      .catch((e: Error) => { if (live) setState((s) => ({ ...s, error: e.message, loading: false })); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

export function ago(iso: string | null) {
  if (!iso) return '';
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h`;
  return `${Math.floor(m / 1440)}d`;
}
export const isOnline = (iso: string | null) => !!iso && Date.now() - new Date(iso).getTime() < 10 * 60000;

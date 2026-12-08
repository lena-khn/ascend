import { useEffect, useState } from 'react';

import { randomUUID } from 'expo-crypto';

import { fromB64 } from '@/lib/e2ee-core';
import { supabase, userChannel } from '@/lib/supabase';
import { track } from '@/lib/telemetry';

// Multiplayer data. Everything comes from the server (real players only) and goes through
// functions that enforce privacy, blocks and the XP rules. Nothing here is sample data.

export type Crest = { streak?: number; level?: number; rank?: number; rankName?: string; title?: string; frame?: string; achievements?: number; paths?: { id: string; level: number }[]; challenge?: string };
export type LeagueId = 'rookie' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master' | 'legend';
export type BoardRow = { user_id: string; name: string; username: string | null; country: string | null; crest: Crest; league: LeagueId; xp: number; place: number };
export type GuildRow = { guild_id: string; name: string; emblem: string; color: string; members: number; season_xp: number; level: number; place: number };
export type PlayerCard = { id: string; name: string; username: string | null; country: string | null; bio: string; crest: Crest; league: LeagueId; guild_id: string | null; guild_name: string | null; is_friend: boolean; friend_status: 'friends' | 'sent' | 'received' | null; partner: boolean; following: boolean; season_xp: number | null; last_active: string | null };
export type Friend = { id: string; name: string; crest: Crest; status: 'pending' | 'accepted'; incoming: boolean; partner: boolean; week_xp: number; last_active: string | null };
export type EventRow = { id: string; title: string; description: string; rules: string[]; starts: string; ends: string; kind: 'solo' | 'guild'; reward: string; required_days: number; badge: string; category: string };

export const online = () => !!supabase;

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc(fn, args);
  // PGRST202: the server doesn't have this function yet (app is newer than the backend).
  if (error) throw new Error(error.code === 'PGRST202' ? 'This isn’t available yet. Please try again later.' : error.message);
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
/**
 * Fires when one of YOUR server-checked XP events is written or undone (RLS: realtime only ever
 * delivers your own xp_events), so the board can re-rank right away.
 */
export function liveMyXp(me: string, onChange: () => void) {
  if (!supabase) return () => {};
  const client = supabase;
  const ch = userChannel(me, `xp:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'xp_events', filter: `user_id=eq.${me}` }, () => onChange())
    .subscribe();
  return () => { client.removeChannel(ch); };
}
export const fetchMyLeague = (uid: string) => rpc<LeagueId>('league_of', { uid });
export const fetchLastSeason = async () => (await rpc<{ season: string; league: LeagueId; xp: number; place: number; players: number; next_league: LeagueId }[]>('my_last_season'))[0] ?? null;
export const fetchGuildBoard = () => rpc<GuildRow[]>('guild_board', { p_limit: 50 });

// ---- Players and friends -----------------------------------------------------------------
export const fetchPlayer = async (id: string) => (await rpc<PlayerCard[]>('player_card', { target: id }))[0] ?? null;
export const fetchFriends = () => rpc<Friend[]>('my_friends');
export const findPlayers = (q: string) => rpc<{ id: string; name: string; username: string | null; crest: Crest }[]>('find_players', { q });
export const addFriend = (id: string) => rpc<string>('friend_request', { target: id }).then((r) => { track('friend_request', { result: r === 'friends' ? 'friends' : 'sent' }); return r; });
export const respondFriend = (id: string, accept: boolean) => rpc('friend_respond', { other: id, accept });
export const setPartner = (id: string, on: boolean) => rpc('friend_set_partner', { other: id, on_off: on });
export const blockPlayer = (id: string) => rpc('block_player', { target: id });
export async function follow(me: string, id: string, on: boolean) {
  if (!supabase) return;
  if (on) await supabase.from('follows').insert({ follower: me, followee: id });
  else await supabase.from('follows').delete().eq('follower', me).eq('followee', id);
}
/** Report a player, post, comment or room message (moderators review it; 3 reports hide public content until reviewed). */
export const report = (kind: 'user' | 'room_message' | 'activity' | 'comment', ref: number | null, user: string | null, reason: string, content: string | null = null) =>
  rpc('report_content', { p_kind: kind, p_ref: ref, p_user: user, p_reason: reason, p_content: content });
export const reportPlayer = (_me: string, id: string, reason: string) => report('user', null, id, reason);

// ---- Guilds -------------------------------------------------------------------------------
export const createGuild = (name: string, emblem: string, color: string, description: string, open: boolean) =>
  rpc<string>('guild_create', { p_name: name, p_emblem: emblem, p_color: color, p_description: description, p_open: open });
export const joinGuild = (id: string) => rpc('guild_join', { g: id });
export const leaveGuild = () => rpc('guild_leave');
export const requestGuild = (id: string, message = '') => rpc('guild_request_join', { g: id, p_message: message });
export const respondGuildRequest = (id: string, user: string, accept: boolean) => rpc('guild_respond_request', { g: id, target: user, accept });
export const fetchGuildRequests = (id: string) => rpc<{ user_id: string; name: string; message: string; created_at: string }[]>('guild_join_requests', { g: id });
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
export type FeedFilter = 'all' | 'following' | 'friends' | 'groups' | 'discover' | 'mine';
export type PostKind = 'post' | 'progress' | 'question' | 'workout' | 'learning' | 'habit' | 'achievement' | 'challenge' | 'share';
export type Visibility = 'public' | 'friends' | 'private';
export type Activity = { id: number; user_id: string; name: string; username: string | null; crest: Crest; kind: string; body: string; data: Record<string, unknown>; media: string[]; visibility: Visibility;
  shared_from: number | null; shared_body: string | null; shared_name: string | null; created_at: string; reactions: Record<string, number>; my_reaction: string | null; comments: number };
export type Comment = { id: number; user_id: string; name: string; body: string; parent_id: number | null; created_at: string; edited_at?: string | null };

/** Automatic posts from the app (level-ups, achievements, boss wins). */
export const postActivity = (kind: string, body: string, data: Record<string, unknown> = {}, visibility: 'public' | 'friends' = 'friends') =>
  rpc<number | null>('post_activity', { p_kind: kind, p_body: body, p_data: data, p_visibility: visibility });
/** Posts people write. */
export const createPost = (kind: PostKind, body: string, visibility: Visibility, media: string[] = [], sharedFrom: number | null = null, data: Record<string, unknown> = {}) =>
  rpc<number>('post_create', { p_kind: kind, p_body: body, p_visibility: visibility, p_media: media, p_shared_from: sharedFrom, p_data: data });
export const fetchFeed = (filter: FeedFilter = 'all', before: string | null = null, limit = 30) => rpc<Activity[]>('feed', { p_filter: filter, p_before: before, p_limit: limit, p_item: null });
export const fetchPost = async (id: number) => (await rpc<Activity[]>('feed', { p_filter: 'item', p_before: null, p_limit: 1, p_item: id }))[0] ?? null;
export async function deletePost(id: number) {
  if (!supabase) return;
  const { error } = await supabase.from('activity').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
/** Edit your own post / reply (server checks author, spam rules and moderation state). */
export const editPost = (id: number, body: string) => rpc<null>('post_edit', { p_id: id, p_body: body });
export const editComment = (id: number, body: string) => rpc<null>('comment_edit', { p_id: id, p_body: body });
export async function react(me: string, activityId: number, emoji: string | null) {
  if (!supabase) return;
  if (emoji) await supabase.from('activity_reactions').upsert({ activity_id: activityId, user_id: me, emoji });
  else await supabase.from('activity_reactions').delete().eq('activity_id', activityId).eq('user_id', me);
}
/**
 * New posts as they're published. Realtime applies the same row-level security as reads, so this
 * only ever delivers posts the viewer may see (their own, friends', followed or public ones).
 * The callback gets the new post's id; the caller fetches it through the feed RPC (names, reactions).
 */
export function liveFeed(me: string, onNew: (id: number, author: string) => void) {
  if (!supabase) return () => {};
  const client = supabase;
  const ch = userChannel(me, `feed:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity' }, (p) => { const r = p.new as { id: number; user_id: string }; onNew(r.id, r.user_id); })
    .subscribe();
  return () => { client.removeChannel(ch); };
}
/**
 * Calls a function added by a newer migration. If the server doesn't have it yet, returns `fallback`
 * instead of failing, so the screens keep working (without that one feature) on an older backend.
 */
/** False once we learn the server doesn't have the saved-posts migration yet (bookmarks are then hidden). */
export const socialFeatures = { saves: true };
async function rpcSoft<T>(fn: string, args: Record<string, unknown>, fallback: T): Promise<T> {
  if (!supabase) return fallback;
  const { data, error } = await supabase.rpc(fn, args);
  if (error) { if (error.code === 'PGRST202' || error.code === '42883') { if (fn === 'feed_extras' || fn === 'saved_posts') socialFeatures.saves = false; return fallback; } throw new Error(error.message); }
  return (data ?? fallback) as T;
}

/** Screens showing posts listen here, so a post made or deleted elsewhere shows up at once. */
const postListeners = new Set<() => void>();
export const onPostsChanged = (fn: () => void) => { postListeners.add(fn); return () => { postListeners.delete(fn); }; };
export const postsChanged = () => postListeners.forEach((fn) => fn());

// ---- Saved posts, comment previews, profiles (migration 20261214000000_social_home) ---------------
export type CommentPreview = { id: number; user_id: string; name: string; body: string };
export type FeedExtras = Record<number, { saved: boolean; previews: CommentPreview[] }>;
/** Saved flag and the newest two comments for a page of posts. Empty when the server is older. */
export async function fetchFeedExtras(ids: number[]): Promise<FeedExtras> {
  if (!ids.length) return {};
  const rows = await rpcSoft<{ id: number; saved: boolean; previews: CommentPreview[] }[]>('feed_extras', { p_ids: ids.slice(0, 60) }, []);
  return Object.fromEntries(rows.map((r) => [Number(r.id), { saved: r.saved, previews: r.previews ?? [] }]));
}
export const savePost = (id: number, on: boolean) => rpc<boolean>('post_save', { p_id: id, p_on: on }).then((r) => { track('post_save', { on }); return r; });
export const fetchSaved = () => rpcSoft<Activity[]>('saved_posts', { p_limit: 60 }, []);
/** Someone's posts for their profile grid (only what you're allowed to see). */
export const fetchUserPosts = (user: string, before: string | null = null) => rpcSoft<Activity[] | null>('user_posts', { p_user: user, p_before: before, p_limit: 30 }, null);
export type ProfileStats = { posts: number; followers: number; following: number; friends: number };
export const fetchProfileStats = async (user: string) => (await rpcSoft<ProfileStats[]>('profile_stats', { p_user: user }, []))[0] ?? null;

// ---- Group overview (welcome page) --------------------------------------------------------------
export type RoomOverview = { members: number; new_this_week: number; newcomers: { user_id: string; name: string; joined_at: string }[]; my_joined_at: string | null; can_announce: boolean;
  announcement: { id: number; user_id: string; name: string; body: string; created_at: string } | null };
export const fetchRoomOverview = async (room: string) => (await rpcSoft<RoomOverview[]>('room_overview', { cid: room }, []))[0] ?? null;

export const fetchComments = (activityId: number) => rpc<Comment[]>('activity_comments_for', { p_activity: activityId });
export async function addComment(me: string, activityId: number, body: string, parentId: number | null = null) {
  if (!supabase) return false;
  const { error } = await supabase.from('activity_comments').insert({ activity_id: activityId, user_id: me, body, parent_id: parentId });
  if (error) throw new Error(error.message);
  return true;
}
export async function deleteComment(id: number) { await supabase?.from('activity_comments').delete().eq('id', id); }

/** Upload a post photo (JPEG from the picker) to the private post-media bucket. Returns its path. */
export async function uploadPostPhoto(me: string, base64: string) {
  if (!supabase) throw new Error('offline');
  const bytes = fromB64(base64);
  if (bytes.length > 5 * 1024 * 1024) throw new Error('Photos can be up to 5 MB.');
  const path = `${me}/${randomUUID().toLowerCase()}.jpg`;
  const { error } = await supabase.storage.from('post-media').upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
/** Upload a short video (≤ 60 s, ≤ 50 MB) for a post. Read from the local file, not base64, to save memory. */
export async function uploadPostVideo(me: string, uri: string, mime: string) {
  if (!supabase) throw new Error('offline');
  const quicktime = /quicktime/.test(mime);
  const bytes = await (await fetch(uri)).arrayBuffer();
  if (bytes.byteLength > 50 * 1024 * 1024) throw new Error('Videos can be up to 50 MB.');
  const path = `${me}/${randomUUID().toLowerCase()}.${quicktime ? 'mov' : 'mp4'}`;
  const { error } = await supabase.storage.from('post-media').upload(path, bytes, { contentType: quicktime ? 'video/quicktime' : 'video/mp4', upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
const photoUrls = new Map<string, { url: string; exp: number }>();
/** Short-lived signed URLs for post photos (the bucket is private). */
export async function photoUrl(path: string) {
  const hit = photoUrls.get(path);
  if (hit && hit.exp > Date.now()) return hit.url;
  if (!supabase) return null;
  const { data } = await supabase.storage.from('post-media').createSignedUrl(path, 3600);
  if (data?.signedUrl) photoUrls.set(path, { url: data.signedUrl, exp: Date.now() + 3_000_000 });
  return data?.signedUrl ?? null;
}

// ---- Notifications ------------------------------------------------------------------------------
export type Note = { id: number; kind: string; actor_id: string | null; actor_name: string | null; data: Record<string, unknown>; created_at: string; read_at: string | null };
export const fetchNotes = (limit = 60) => rpc<Note[]>('my_notifications', { p_limit: limit });
export const markNotesRead = (ids: number[] | null = null) => rpc('notifications_mark_read', { p_ids: ids });
export function subscribeNotes(me: string, onNew: (n: Note) => void) {
  if (!supabase) return () => {};
  const client = supabase;
  const ch = userChannel(me, 'notes').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${me}` }, (p) => onNew(p.new as Note)).subscribe();
  return () => { client.removeChannel(ch); };
}
export function noteText(n: Note): { title: string; href: string } {
  const who = n.actor_name || 'Someone';
  const d = n.data as Record<string, string | boolean | undefined>;
  switch (n.kind) {
    case 'friend_request': return { title: `${who} sent you a friend request`, href: '/friends' };
    case 'friend_accept': return { title: `${who} accepted your friend request`, href: `/player/${n.actor_id}` };
    case 'guild_invite': return { title: d.accepted ? `You joined ${d.guild ?? 'the guild'}` : `${who} invited you to ${d.guild ?? 'their guild'}`, href: `/guild/${d.guild_id}` };
    case 'guild_request': return { title: `${who} asked to join your guild`, href: `/guild/${d.guild_id}` };
    case 'comment': return { title: `${who} commented on your post`, href: `/activity/${d.activity_id}` };
    case 'reply': return { title: `${who} replied to you`, href: d.activity_id ? `/activity/${d.activity_id}` : roomHref(String(d.room ?? 'global')) };
    case 'reaction': return { title: `${who} reacted to your post`, href: `/activity/${d.activity_id}` };
    case 'mention': return { title: `${who} mentioned you in #${d.channel ?? 'chat'}`, href: roomHref(String(d.room ?? 'global')) };
    case 'group_added': return { title: `${who} added you to ${d.name ?? 'a group'}`, href: `/dm/${d.conversation_id}` };
    case 'challenge_invite': return { title: `${who} invited you to ${d.title ?? 'a challenge'}`, href: `/event/${d.event_id}` };
    case 'challenge_complete': return { title: 'Challenge complete — badge earned', href: `/event/${d.event_id}` };
    case 'challenge_milestone': return { title: `Day ${d.milestone} in ${d.title ?? 'your challenge'} — milestone reached`, href: `/event/${d.event_id}` };
    case 'challenge_update': return { title: `${who} finished ${d.title ?? 'the challenge'}`, href: `/event/${d.event_id}` };
    case 'challenge_overtaken': return { title: `${who} moved ahead of you in ${d.title ?? 'a challenge'}`, href: `/event/${d.event_id}` };
    case 'challenge_streak': return { title: `Your group hit a ${d.milestone}-day shared streak in ${d.title ?? 'a challenge'}`, href: `/event/${d.event_id}` };
    case 'challenge_nudge': return { title: `One more completion keeps the ${d.title ?? 'group'} streak going today`, href: `/event/${d.event_id}` };
    case 'challenge_joined': return { title: `${who} joined ${d.title ?? 'your challenge'}`, href: `/event/${d.event_id}` };
    case 'challenge_review': return { title: `${who} sent proof for ${d.title ?? 'your challenge'}`, href: `/event/manage/${d.event_id}` };
    case 'challenge_cancelled': return { title: `${d.title ?? 'A challenge'} was cancelled — your progress stays in your history`, href: `/event/${d.event_id}` };
    case 'follow': return { title: `${who} started following you`, href: `/player/${n.actor_id}` };
    case 'moderation': return { title: d.action === 'removed' ? 'A moderator removed something you posted' : `Your account was restricted (${d.action})`, href: '/safety' };
    case 'server_request': return { title: `${who} asked to join ${d.name ?? 'your server'}`, href: `/server/${d.server_id}` };
    case 'server_accept': return { title: `You’re in: ${d.name ?? 'server'}`, href: `/server/${d.server_id}` };
    case 'rank_up': return { title: d.scope === 'friends' ? `You moved up to #${d.place} among friends this week` : `You’re now #${d.place} this week`, href: '/leaderboard' };
    case 'rank_passed': return { title: `${who} passed you on the friends board — you’re #${d.place}`, href: '/leaderboard' };
    case 'appeal': return { title: d.accepted ? 'Your appeal was accepted' : 'Your appeal was reviewed', href: '/safety' };
    default: return { title: 'Update', href: '/community' };
  }
}
const roomHref = (room: string) => (room.startsWith('event:') ? `/event/${room.slice(6)}` : room.startsWith('guild:') ? `/guild/${room.slice(6)}` : `/server/${room}`);

// ---- Presence -------------------------------------------------------------------------------------
export const heartbeat = () => rpc('heartbeat').catch(() => {});
export const fetchOnlineFriends = () => rpc<{ id: string; name: string; crest: Crest; last_active: string }[]>('online_friends');
export type RoomMember = { user_id: string; name: string; username: string | null; crest: Crest; role: string; last_active: string | null };
export const fetchRoomMembers = (room: string) => rpc<RoomMember[]>('room_members', { cid: room, p_limit: 200 });

// ---- My settings ---------------------------------------------------------------------------------
export type MyProfile = { id: string; name: string; username: string | null; country: string | null; bio: string; private_profile: boolean; share_stats: boolean; dm_policy: 'everyone' | 'friends' | 'nobody';
  show_online: boolean; read_receipts: boolean; typing_indicators: boolean; interests: string[]; notify_prefs: Record<string, boolean>; role: 'member' | 'moderator' | 'admin'; push_enabled: boolean; push_messages: boolean; avatar_path: string | null; share_achievements?: boolean;
  quiet_start?: string | null; quiet_end?: string | null; time_zone?: string | null; mention_policy?: 'everyone' | 'friends' | 'nobody' };
export const fetchMyProfile = async () => (await rpc<MyProfile[]>('my_profile'))[0] ?? null;
let myProfileCache: Promise<MyProfile | null> | null = null;
/** Cached own settings (typing indicator / read receipt switches used by chat screens). */
export const myProfileCached = () => (myProfileCache ??= fetchMyProfile().catch(() => null));
export async function saveMyProfile(me: string, patch: Partial<Omit<MyProfile, 'id' | 'role' | 'avatar_path'>>) {
  if (!supabase) return;
  const { error } = await supabase.from('profiles').update(patch).eq('id', me);
  if (error) {
    const m = error.message;
    throw new Error(/duplicate|unique/i.test(m) ? 'That username is taken. Try another.' : /reserved/i.test(m) ? 'That username is reserved. Try another.' : /required|null value/i.test(m) ? 'Everyone needs a username.' : m);
  }
  myProfileCache = null;
}

export type UsernameStatus = 'available' | 'taken' | 'reserved' | 'invalid' | 'yours';
/** Whether a username is free (checked on the server, which sees every account, including private ones). */
export const usernameAvailable = (u: string) => rpc<UsernameStatus>('username_available', { u });
/** Same check before an account exists (sign-up). Never says who has a name. */
export const usernameFree = (u: string) => rpc<Exclude<UsernameStatus, 'yours'>>('username_free', { u });

// ---- Friends extras ------------------------------------------------------------------------------
export const removeFriend = (id: string) => rpc('friend_remove', { other: id });
export const unblockPlayer = (id: string) => rpc('unblock_player', { target: id });
export const fetchBlocks = () => rpc<{ id: string; name: string | null }[]>('my_blocks');

// ---- Moderation ------------------------------------------------------------------------------------
export type QueueItem = { server_id: string | null; id: number; created_at: string; reporter_id: string; reporter_name: string; reported_user: string | null; reported_name: string | null; kind: string; ref: number | null; reason: string; content: string | null; public_body: string | null; status: string; resolution: string | null; reports_on_user: number; event_id?: string | null };
export const modQueue = (status = 'open') => rpc<QueueItem[]>('mod_queue', { p_status: status });
export const modResolve = (id: number, action: 'remove' | 'dismiss', note: string) => rpc('mod_resolve', { p_report: id, p_action: action, p_note: note });
export const modRestrict = (user: string, kind: 'mute' | 'suspend', hours: number, reason: string) => rpc('mod_restrict', { p_user: user, p_kind: kind, p_hours: hours, p_reason: reason });
export type AppealRow = { id: number; user_id: string; name: string; restriction_kind: string | null; restriction_reason: string | null; report_reason: string | null; body: string; created_at: string };
export const modAppeals = () => rpc<AppealRow[]>('mod_appeals');
export const modDecideAppeal = (id: number, accept: boolean, note: string) => rpc('mod_decide_appeal', { p_appeal: id, p_accept: accept, p_note: note });
export type ModerationItem = { kind: 'restriction' | 'removal'; id: number; detail: string; until: string | null; created_at: string; active: boolean; appeal_status: string | null };
export const myModeration = () => rpc<ModerationItem[]>('my_moderation');
export const appeal = (item: ModerationItem, body: string) => rpc('appeal_create', { p_restriction: item.kind === 'restriction' ? item.id : null, p_report: item.kind === 'removal' ? item.id : null, p_body: body });

// ---- Servers ----------------------------------------------------------------------------------
export const fetchServerStats = () => rpc<{ server_id: string; members: number; active: number; messages_today: number }[]>('server_stats');
export async function myServers(me: string) {
  if (!supabase) return [];
  const { data } = await supabase.from('server_members').select('server_id').eq('user_id', me);
  return (data ?? []).map((r) => r.server_id as string);
}
export async function setServer(me: string, id: string, join: boolean) {
  if (!supabase) return;
  if (id.startsWith('u-')) { if (join) await rpc('server_join', { p_server: id, p_message: '' }); else await rpc('server_leave', { p_server: id }); return; }
  if (join) await supabase.from('server_members').upsert({ server_id: id, user_id: me }, { onConflict: 'server_id,user_id', ignoreDuplicates: true });
  else await supabase.from('server_members').delete().eq('server_id', id).eq('user_id', me);
}

// ---- User-created servers ------------------------------------------------------------------------
export type ServerRole = 'owner' | 'admin' | 'moderator' | 'member';
export type CustomServer = { id: string; name: string; description: string; icon: string; color: string; visibility: 'public' | 'private'; owner: string; my_role: ServerRole | null; members: number; channels: { id: string; topic: string }[]; pending: number; can_read: boolean };
export type DirectoryServer = { id: string; name: string; description: string; icon: string; color: string; visibility: 'public' | 'private'; members: number; active: number; my_role: ServerRole | null };
export type ServerPerson = { user_id: string; name: string; crest: Crest; role: ServerRole | null; last_active: string | null; requested: boolean; message: string | null };
export const rankOfRole = (r: string | null | undefined) => ({ owner: 4, admin: 3, moderator: 2, member: 1 } as Record<string, number>)[r ?? ''] ?? 0;
/** Who may create community groups: verified streak, groups owned, groups allowed (7 days → 1, 60 → 3, 90 → 5). */
export type GroupGate = { streak: number; owned: number; allowed: number; can_create: boolean; next_at: number | null; next_allowed: number | null; exempt: boolean };
export const fetchGroupGate = async () => (await rpc<GroupGate[]>('server_create_status'))[0] ?? null;
/** Streak tiers for creating community groups, shown in the app (the server enforces the same table). */
export const GROUP_TIERS = [{ days: 7, groups: 1 }, { days: 60, groups: 3 }, { days: 90, groups: 5 }] as const;

export const createServer = (name: string, description: string, icon: string, color: string, visibility: 'public' | 'private', channels: string[]) =>
  rpc<string>('server_create', { p_name: name, p_description: description, p_icon: icon, p_color: color, p_visibility: visibility, p_channels: channels });
export const fetchServerInfo = async (id: string) => (await rpc<CustomServer[]>('server_info', { p_server: id }))[0] ?? null;
export const fetchDirectory = (q = '') => rpc<DirectoryServer[]>('server_directory', { p_query: q });
export const fetchServerPeople = (id: string) => rpc<ServerPerson[]>('server_people', { p_server: id });
export const joinServer = (id: string, message = '') => rpc<'joined' | 'requested'>('server_join', { p_server: id, p_message: message }).then((r) => { track('group_join', { result: r }); return r; });
export const leaveServer = (id: string) => rpc('server_leave', { p_server: id });
export const updateServer = (id: string, s: { name: string; description: string; icon: string; color: string; visibility: 'public' | 'private' }) =>
  rpc('server_update', { p_server: id, p_name: s.name, p_description: s.description, p_icon: s.icon, p_color: s.color, p_visibility: s.visibility });
export const setServerChannel = (id: string, channel: string, topic: string, remove = false) => rpc('server_channel_set', { p_server: id, p_channel: channel, p_topic: topic, p_delete: remove });
export const respondServer = (id: string, user: string, accept: boolean) => rpc('server_respond', { p_server: id, p_user: user, p_accept: accept });
export const setServerRole = (id: string, user: string, role: ServerRole) => rpc('server_set_role', { p_server: id, p_user: user, p_role: role });
export const kickFromServer = (id: string, user: string, ban: boolean) => rpc('server_kick', { p_server: id, p_user: user, p_ban: ban });
export const deleteServer = (id: string) => rpc('server_delete', { p_server: id });
export const reportServer = (id: string, reason: string) => rpc('report_server', { p_server: id, p_reason: reason });
export const modHideServer = (id: string, hidden: boolean) => rpc('mod_hide_server', { p_server: id, p_hidden: hidden });
export const modHideChallenge = (id: string, hidden: boolean) => rpc('mod_hide_challenge', { p_event: id, p_hidden: hidden });
export const modClearAvatar = (user: string) => rpc('mod_clear_avatar', { p_user: user });

// ---- Events ---------------------------------------------------------------------------------------
export async function fetchEvents() {
  if (!supabase) return { events: [] as EventRow[], counts: {} as Record<string, number> };
  const [{ data }, counts] = await Promise.all([supabase.from('events').select('*').order('starts'), rpc<{ event_id: string; participants: number }[]>('event_counts')]);
  return { events: (data ?? []) as EventRow[], counts: Object.fromEntries(counts.map((c) => [c.event_id, c.participants])) };
}
export type EventProgress = { joined: boolean; active_days: number; elapsed_days: number; total_days: number; required_days: number; xp: number; place: number | null; completed: boolean; badge_awarded: boolean };
export const fetchEventProgress = async (id: string) => (await rpc<EventProgress[]>('event_progress', { p_event: id }))[0] ?? null;
export const claimEventBadge = (id: string) => rpc<boolean>('event_claim', { p_event: id }).then((r) => { track('challenge_complete'); return r; });
export const inviteToEvent = (id: string, friend: string) => rpc('event_invite', { p_event: id, target: friend });
export const fetchBadges = (uid: string | null = null) => rpc<{ event_id: string; title: string; badge: string; reward: string; awarded_at: string }[]>('my_badges', { uid });
export const fetchEventBoard = (id: string) => rpc<{ user_id: string; name: string; guild_id: string | null; xp: number; place: number; participants: number }[]>('event_board', { p_event: id });
export const joinEvent = (_me: string, id: string, join: boolean) => rpc('event_join', { p_event: id, p_join: join });
export async function myEvents(me: string) {
  if (!supabase) return [];
  const { data } = await supabase.from('event_participants').select('event_id').eq('user_id', me);
  return (data ?? []).map((r) => r.event_id as string);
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

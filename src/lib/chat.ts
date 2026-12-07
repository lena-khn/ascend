// Direct and group chats. Message contents are end-to-end encrypted (src/lib/e2ee.ts); the server
// stores envelopes it cannot read. Typing indicators and live receipts use a private Realtime topic
// that only members can join (enforced by the database, see realtime_topic_allowed()).
import type { RealtimeChannel } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';

import { decryptFile, encryptFile, fromB64, toB64, type Envelope, type Payload } from '@/lib/e2ee-core';
import { open, seal } from '@/lib/e2ee';
import { supabase, userChannel } from '@/lib/supabase';
import { track } from '@/lib/telemetry';
import type { Crest } from '@/lib/social';

export type RawDM = { id: number; conversation_id: string; sender_id: string; kind: 'text' | 'system' | 'achievement' | 'challenge' | 'progress'; body: string | null; enc: Envelope | null; reply_to: number | null; created_at: string; edited_at: string | null; deleted_at: string | null };
export type Msg = RawDM & { payload?: Payload; error?: string; legacy?: boolean };
export type ConvInfo = { id: string; is_group: boolean; name: string | null; description: string; avatar_path: string | null; pinned: number[]; created_by: string; created_at: string; my_role: 'owner' | 'admin' | 'member'; my_status: 'active' | 'request'; muted: boolean };
export type Person = { user_id: string; name: string; username: string | null; crest: Crest; role: 'owner' | 'admin' | 'member'; status: string; joined_at: string; last_active: string | null };
export type Receipt = { user_id: string; last_delivered: string | null; last_read: string | null };
export type InboxItem = { conversation_id: string; is_group: boolean; name: string | null; avatar_path: string | null; other_id: string | null; other_name: string | null; other_last_active: string | null; status: 'active' | 'request'; role: string; muted: boolean; members: number; last_id: number | null; last_sender: string | null; last_kind: string | null; last_body: string | null; last_enc: Envelope | null; last_deleted: boolean; last_at: string | null; unread: number; preview: string };

const db = () => { if (!supabase) throw new Error('offline'); return supabase; };
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Turn a server row into something to show, decrypting on this device. */
export async function reveal(me: string, m: RawDM): Promise<Msg> {
  if (m.deleted_at) return m;
  if (m.kind === 'system') return m;
  if (!m.enc) return { ...m, legacy: true, payload: m.body ? { t: 'text', b: m.body } : undefined }; // sent before E2EE existed
  const o = await open(me, m.conversation_id, { id: m.id, sender_id: m.sender_id, enc: m.enc, edited_at: m.edited_at });
  return o.ok ? { ...m, payload: o.payload } : { ...m, error: o.reason };
}

export function previewOf(p?: Payload, fallback = 'Encrypted message') {
  if (!p) return fallback;
  if (p.t === 'image') return p.b ? `Photo: ${p.b}` : 'Photo';
  if (p.t === 'file') return `File: ${p.f?.name ?? 'attachment'}`;
  if (p.t === 'progress') return `Progress: ${p.b}`;
  if (p.t === 'challenge') return `Challenge: ${p.b}`;
  if (p.t === 'achievement') return `Achievement: ${p.b}`;
  return p.b;
}

export async function inbox(me: string): Promise<InboxItem[]> {
  const rows = await rpc<Omit<InboxItem, 'preview'>[]>('dm_inbox');
  return Promise.all(rows.map(async (r) => {
    let preview = 'No messages yet';
    if (r.last_deleted) preview = 'Message deleted';
    else if (r.last_kind === 'system') preview = r.last_body ?? '';
    else if (r.last_enc && r.last_id && r.last_sender) {
      const m = await reveal(me, { id: r.last_id, conversation_id: r.conversation_id, sender_id: r.last_sender, kind: 'text', body: null, enc: r.last_enc, reply_to: null, created_at: r.last_at!, edited_at: null, deleted_at: null });
      preview = m.payload ? previewOf(m.payload) : 'Encrypted message';
    } else if (r.last_body) preview = r.last_body;
    if (r.last_sender === me && r.last_kind !== 'system' && !r.last_deleted && r.last_id) preview = `You: ${preview}`;
    return { ...r, preview };
  }));
}

export async function history(me: string, conversation: string, before?: string, limit = 40): Promise<Msg[]> {
  let q = db().from('direct_messages').select('id, conversation_id, sender_id, kind, body, enc, reply_to, created_at, edited_at, deleted_at').eq('conversation_id', conversation).order('created_at', { ascending: false }).limit(limit);
  if (before) q = q.lt('created_at', before);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return Promise.all(((data ?? []) as RawDM[]).map((m) => reveal(me, m)));
}

export async function send(me: string, conversation: string, payload: Payload, replyTo?: number | null) {
  const { env, changed } = await seal(me, conversation, payload);
  const { error } = await db().from('direct_messages').insert({ conversation_id: conversation, sender_id: me, enc: env, reply_to: replyTo ?? null });
  if (error) throw new Error(/row-level security/.test(error.message) ? 'You can’t send messages in this chat.' : error.message);
  track('dm_sent', { kind: payload.t === 'image' || payload.t === 'file' ? payload.t : 'text', reply: !!replyTo });
  return { changed };
}

export async function edit(me: string, conversation: string, id: number, payload: Payload) {
  const { env } = await seal(me, conversation, payload);
  await rpc('dm_edit', { p_id: id, p_enc: env });
}
export const remove = (id: number) => rpc('dm_delete', { p_id: id });

// ---- encrypted files ---------------------------------------------------------------------------
export const uuid4 = () => Crypto.randomUUID().toLowerCase();
export const MAX_FILE = 8 * 1024 * 1024;

/** Encrypt a photo/file on this device, upload the ciphertext, then send its key inside an encrypted message. */
export async function sendFile(me: string, conversation: string, file: { base64: string; name: string; mime: string; w?: number; h?: number }, caption = '') {
  const bytes = fromB64(file.base64);
  if (bytes.length > MAX_FILE) throw new Error('Files can be up to 8 MB.');
  const sealed = encryptFile(bytes);
  const path = `${conversation}/${me}/${uuid4()}.bin`;
  const { error } = await db().storage.from('dm-media').upload(path, sealed.data, { contentType: 'application/octet-stream', upsert: false });
  if (error) throw new Error(error.message);
  const image = file.mime.startsWith('image/');
  return send(me, conversation, { t: image ? 'image' : 'file', b: caption, f: { path, key: sealed.key, n: sealed.n, name: file.name.slice(0, 80), size: bytes.length, mime: file.mime, w: file.w, h: file.h } });
}

const fileCache = new Map<string, string>();
/** Download and decrypt a chat file; returns a data: URI. */
export async function loadFile(f: NonNullable<Payload['f']>) {
  const hit = fileCache.get(f.path);
  if (hit) return hit;
  const { data, error } = await db().storage.from('dm-media').createSignedUrl(f.path, 60);
  if (error || !data) throw new Error(error?.message ?? 'File unavailable');
  const res = await fetch(data.signedUrl);
  if (!res.ok) throw new Error('File unavailable');
  const plain = decryptFile(new Uint8Array(await res.arrayBuffer()), f.key, f.n);
  const uri = `data:${/^[\w/+.-]+$/.test(f.mime) ? f.mime : 'application/octet-stream'};base64,${toB64(plain)}`;
  if (fileCache.size > 40) fileCache.clear();
  fileCache.set(f.path, uri);
  return uri;
}

// ---- receipts, requests ----------------------------------------------------------------------
export const mark = (conversation: string, read = true) => rpc('dm_mark', { c: conversation, p_read: read });
export const accept = (conversation: string) => rpc('dm_accept', { c: conversation });
export const receipts = (conversation: string) => rpc<Receipt[]>('dm_receipts', { c: conversation });
export async function setMuted(me: string, conversation: string, muted: boolean) {
  const { error } = await db().from('conversation_members').update({ muted }).eq('conversation_id', conversation).eq('user_id', me);
  if (error) throw new Error(error.message);
}
export async function react(me: string, message: number, emoji: string | null) {
  if (emoji) await db().from('dm_reactions').upsert({ message_id: message, user_id: me, emoji });
  else await db().from('dm_reactions').delete().eq('message_id', message).eq('user_id', me);
}
export async function reactionsFor(ids: number[]) {
  if (!ids.length) return [] as { message_id: number; user_id: string; emoji: string }[];
  const { data } = await db().from('dm_reactions').select('message_id, user_id, emoji').in('message_id', ids);
  return (data ?? []) as { message_id: number; user_id: string; emoji: string }[];
}

/** Open (or create) a one-to-one chat. Respects the other person's "who can message me" setting. */
export const startDirect = (user: string) => rpc<string>('dm_start', { target: user });
/** Send a short encrypted text to someone (used for cheers and challenges from profiles). */
export async function sendTo(me: string, user: string, payload: Payload) {
  const c = await startDirect(user);
  await send(me, c, payload);
  return c;
}

// ---- groups -----------------------------------------------------------------------------------
export const info = async (c: string) => (await rpc<ConvInfo[]>('conversation_info', { c }))[0] ?? null;
export const people = (c: string) => rpc<Person[]>('conversation_people', { c });
export const createGroup = (name: string, members: string[]) => rpc<string>('dm_group', { p_name: name, members });
export const updateGroup = (c: string, name: string, description: string) => rpc('group_update', { c, p_name: name, p_description: description, p_avatar: null });
export const addMember = (c: string, user: string) => rpc('group_add', { c, target: user });
export const removeMember = (c: string, user: string) => rpc('group_remove', { c, target: user });
export const setRole = (c: string, user: string, role: 'owner' | 'admin' | 'member') => rpc('group_set_role', { c, target: user, p_role: role });
export const leave = (c: string) => rpc('group_leave', { c });
export const pin = (c: string, message: number, on: boolean) => rpc('group_pin', { c, p_message: message, p_on: on });

/** Report a message. The server can't read encrypted chats, so the person reporting chooses whether to include the decrypted text. */
export const reportMessage = (id: number, reason: string, content: string | null) => rpc('report_content', { p_kind: 'dm', p_ref: id, p_user: null, p_reason: reason, p_content: content });

// ---- live updates ----------------------------------------------------------------------------
export type Live = { typing: (on: boolean) => void; ping: () => void; stop: () => void };

/**
 * Subscribe to a chat: new/edited/deleted messages (Postgres changes, RLS-filtered) and a private
 * broadcast topic for typing and receipt pings.
 */
export function live(me: string, conversation: string, h: { onRow: (m: RawDM, kind: 'INSERT' | 'UPDATE') => void; onDelete?: (id: number) => void; onTyping?: (user: string, on: boolean) => void; onReceipt?: () => void; onReaction?: () => void }): Live {
  const client = db();
  const channels: RealtimeChannel[] = [];
  channels.push(userChannel(me, `dm:${conversation}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `conversation_id=eq.${conversation}` }, (p) => h.onRow(p.new as RawDM, 'INSERT'))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'direct_messages', filter: `conversation_id=eq.${conversation}` }, (p) => h.onRow(p.new as RawDM, 'UPDATE'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_reactions' }, () => h.onReaction?.())
    .subscribe());
  let topic: RealtimeChannel | null = null;
  client.realtime.setAuth().finally(() => {
    topic = client.channel(`dm:${conversation}`, { config: { private: true, broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, (p) => { const x = p.payload as { u: string; on: boolean }; if (x.u !== me) h.onTyping?.(x.u, x.on); })
      .on('broadcast', { event: 'receipt' }, () => h.onReceipt?.())
      .subscribe();
    channels.push(topic);
  });
  let lastTyping = 0;
  return {
    typing: (on) => {
      const now = Date.now();
      if (on && now - lastTyping < 2500) return; // at most one "typing" ping every 2.5 s
      lastTyping = on ? now : 0;
      topic?.send({ type: 'broadcast', event: 'typing', payload: { u: me, on } });
    },
    ping: () => { topic?.send({ type: 'broadcast', event: 'receipt', payload: {} }); },
    stop: () => { for (const c of channels) client.removeChannel(c); },
  };
}

/** Inbox auto-refresh: any new message in any of my chats (RLS limits what arrives). */
export function liveInbox(me: string, onChange: () => void) {
  const client = db();
  const ch = userChannel(me, `inbox:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages' }, onChange)
    .subscribe();
  return () => { client.removeChannel(ch); };
}

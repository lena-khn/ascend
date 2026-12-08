// Profile pictures and the social avatar choice.
//
// Everyone has two identities: an uploaded photo (private `avatars` bucket, shown only where the
// profile itself is visible) and their ASCEND character. `avatar_mode` says which one represents
// them in Community; both are kept, and changing one never touches the other. Every avatar on a
// screen is looked up in ONE batched call (`avatar_info`), so a person looks the same everywhere.
// Photos are shown through short-lived signed URLs; lists use a 160 px thumbnail.
import { randomUUID } from 'expo-crypto';
import { useEffect, useState } from 'react';

import { fromB64 } from '@/lib/e2ee-core';
import type { Look } from '@/lib/points';
import { supabase } from '@/lib/supabase';

export type AvatarMode = 'photo' | 'character';
type Info = { mode: AvatarMode; path: string | null; look: Look };

const infos = new Map<string, Info>();                          // user id -> picture choice
const urls = new Map<string, { url: string | null; exp: number }>(); // "bucket:path" -> signed URL (null = missing)
let pending = new Set<string>();
let flush: Promise<void> | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

/** Batch every avatar on one screen into one query. */
function loadInfo(ids: string[]) {
  ids.filter((i) => !infos.has(i)).forEach((i) => pending.add(i));
  if (!pending.size) return flush ?? Promise.resolve();
  flush ??= new Promise<void>((resolve) => setTimeout(async () => {
    const batch = [...pending]; pending = new Set(); flush = null;
    if (supabase) {
      const { data } = await supabase.rpc('avatar_info', { p_ids: batch });
      const rows = (data ?? []) as { id: string; avatar_mode: AvatarMode; avatar_path: string | null; look: Look }[];
      batch.forEach((i) => {
        const r = rows.find((x) => x.id === i);
        infos.set(i, { mode: r?.avatar_mode ?? 'character', path: r?.avatar_path ?? null, look: r?.look ?? {} });
      });
    }
    resolve();
  }, 30));
  return flush;
}

/** The 160 px version uploaded next to each picture (`…-sm.jpg`). Older pictures don't have one. */
const thumbOf = (path: string) => path.replace(/\.(jpg|png|webp)$/, '-sm.$1');

export async function signedUrl(bucket: 'avatars' | 'dm-media', path: string) {
  const key = `${bucket}:${path}`;
  const hit = urls.get(key);
  if (hit && hit.exp > Date.now()) return hit.url;
  if (!supabase) return null;
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  const url = data?.signedUrl ?? null;
  urls.set(key, { url, exp: Date.now() + (url ? 3_000_000 : 600_000) });
  return url;
}

async function photoUrl(path: string, small: boolean) {
  if (small) { const t = await signedUrl('avatars', thumbOf(path)); if (t) return t; }
  return signedUrl('avatars', path);
}

export type AvatarView = { kind: 'loading' } | { kind: 'photo'; url: string } | { kind: 'character'; look: Look } | { kind: 'initials' };

/**
 * What to show for a person: their photo or their character, as they chose. `small` (≤ 64 px)
 * loads the thumbnail. A photo chosen but missing (removed, or hidden by privacy) shows initials.
 */
export function useAvatar(userId?: string | null, small = true): AvatarView {
  const [view, setView] = useState<AvatarView>({ kind: 'loading' });
  const [v, setV] = useState(0);
  useEffect(() => { const l = () => setV((x) => x + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  useEffect(() => {
    let live = true;
    if (!userId) return;
    loadInfo([userId]).then(async () => {
      const i = infos.get(userId);
      if (!i) { if (live) setView({ kind: 'initials' }); return; }
      if (i.mode === 'character') { if (live) setView({ kind: 'character', look: i.look }); return; }
      const u = i.path ? await photoUrl(i.path, small) : null;
      if (live) setView(u ? { kind: 'photo', url: u } : { kind: 'initials' });
    });
    return () => { live = false; };
  }, [userId, small, v]);
  return userId ? view : { kind: 'initials' };
}

/** Your own picture state (both identities), for the profile editor. */
export function useMyPictures(me: string) {
  const [state, setState] = useState<{ mode: AvatarMode; photo: string | null; path: string | null } | null>(null);
  const [v, setV] = useState(0);
  useEffect(() => { const l = () => setV((x) => x + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  useEffect(() => {
    let live = true;
    infos.delete(me);
    loadInfo([me]).then(async () => {
      const i = infos.get(me);
      const photo = i?.path ? await photoUrl(i.path, false) : null;
      if (live) setState({ mode: i?.mode ?? 'character', photo, path: i?.path ?? null });
    });
    return () => { live = false; };
  }, [me, v]);
  return state;
}

/** Forget cached pictures for one person (after they change theirs) and redraw every avatar. */
export function refreshAvatar(userId: string) { infos.delete(userId); changed(); }

/** Signed URL for a group picture stored in the chat bucket. */
export function useGroupPhotoUrl(path?: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (path) signedUrl('dm-media', path).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [path]);
  return path ? url : null;
}

const MAX_BYTES = 1024 * 1024;

/**
 * Upload a new profile picture (already cropped and compressed: 512 px + 160 px JPEG, base64).
 * The previous picture stays in place until the new one is fully saved; if anything fails the new
 * files are cleaned up and the old picture is untouched. Also makes the photo your social picture.
 */
export async function uploadAvatar(me: string, full: string, thumb?: string) {
  if (!supabase) throw new Error('You’re offline. Your current picture is unchanged.');
  const bytes = fromB64(full);
  if (bytes.length > MAX_BYTES) throw new Error('That picture is too large even after compressing. Try another one.');
  const old = infos.get(me)?.path ?? (await supabase.from('profiles').select('avatar_path').eq('id', me).maybeSingle()).data?.avatar_path ?? null;
  const path = `${me}/${randomUUID().toLowerCase()}.jpg`;
  const store = supabase.storage.from('avatars');
  const { error } = await store.upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(`Upload failed: ${error.message}. Your current picture is unchanged.`);
  if (thumb) await store.upload(thumbOf(path), fromB64(thumb), { contentType: 'image/jpeg', upsert: false }); // optional; lists fall back to the full size
  const { error: e2 } = await supabase.rpc('set_avatar', { p_path: path });
  if (e2) {
    await store.remove([path, thumbOf(path)]);
    throw new Error(`Couldn’t save: ${e2.message}. Your current picture is unchanged.`);
  }
  await supabase.rpc('set_avatar_mode', { p_mode: 'photo' });
  if (old && old !== path) store.remove([old, thumbOf(old)]).catch(() => {});
  refreshAvatar(me);
  return path;
}

/** Remove the photo (the character is untouched). If the photo was your social picture you get the default. */
export async function removeAvatar(me: string) {
  if (!supabase) throw new Error('You’re offline.');
  const old = infos.get(me)?.path ?? (await supabase.from('profiles').select('avatar_path').eq('id', me).maybeSingle()).data?.avatar_path ?? null;
  const { error } = await supabase.rpc('set_avatar', { p_path: null });
  if (error) throw new Error(error.message);
  if (old) await supabase.storage.from('avatars').remove([old, thumbOf(old)]);
  refreshAvatar(me);
}

/** Choose what represents you in Community. Neither picture is deleted. */
export async function setAvatarMode(me: string, mode: AvatarMode) {
  if (!supabase) throw new Error('You’re offline.');
  const { error } = await supabase.rpc('set_avatar_mode', { p_mode: mode });
  if (error) throw new Error(error.message);
  refreshAvatar(me);
}

/** Group picture: visible to group members only (not end-to-end encrypted; see Security screen). */
export async function uploadGroupPhoto(me: string, conversation: string, base64: string, name: string, description: string) {
  if (!supabase) throw new Error('offline');
  const bytes = fromB64(base64);
  if (bytes.length > 2 * 1024 * 1024) throw new Error('Pictures can be up to 2 MB.');
  const path = `${conversation}/${me}/${randomUUID().toLowerCase()}.jpg`;
  const { error } = await supabase.storage.from('dm-media').upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(error.message);
  const { error: e2 } = await supabase.rpc('group_update', { c: conversation, p_name: name, p_description: description, p_avatar: path });
  if (e2) throw new Error(e2.message);
  return path;
}

// Profile and group pictures. Profile pictures live in the private `avatars` bucket and are only
// readable where the profile itself is visible (not private, not blocked). Group pictures live in
// the members-only chat bucket. Both are shown through short-lived signed URLs.
import { randomUUID } from 'expo-crypto';
import { useEffect, useState } from 'react';

import { fromB64 } from '@/lib/e2ee-core';
import { supabase } from '@/lib/supabase';

const paths = new Map<string, string | null>();           // user id -> avatar path
const urls = new Map<string, { url: string; exp: number }>(); // "bucket:path" -> signed URL
let pending = new Set<string>();
let flush: Promise<void> | null = null;

/** Batch lookups of many avatars on one screen into one query. */
function loadPaths(ids: string[]) {
  ids.filter((i) => !paths.has(i)).forEach((i) => pending.add(i));
  if (!pending.size) return Promise.resolve();
  flush ??= new Promise<void>((resolve) => setTimeout(async () => {
    const batch = [...pending]; pending = new Set(); flush = null;
    if (supabase) {
      const { data } = await supabase.from('profiles').select('id, avatar_path').in('id', batch);
      batch.forEach((i) => paths.set(i, (data ?? []).find((r) => r.id === i)?.avatar_path ?? null));
    }
    resolve();
  }, 30));
  return flush;
}

export async function signedUrl(bucket: 'avatars' | 'dm-media', path: string) {
  const key = `${bucket}:${path}`;
  const hit = urls.get(key);
  if (hit && hit.exp > Date.now()) return hit.url;
  if (!supabase) return null;
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  if (data?.signedUrl) urls.set(key, { url: data.signedUrl, exp: Date.now() + 3_000_000 });
  return data?.signedUrl ?? null;
}

/** Signed URL of a person's profile picture, or null (shows initials). */
export function useAvatarUrl(userId?: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (!userId) return;
    loadPaths([userId]).then(async () => {
      const p = paths.get(userId);
      const u = p ? await signedUrl('avatars', p) : null;
      if (live) setUrl(u);
    });
    return () => { live = false; };
  }, [userId]);
  return userId ? url : null;
}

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

export async function uploadAvatar(me: string, base64: string) {
  if (!supabase) throw new Error('offline');
  const bytes = fromB64(base64);
  if (bytes.length > 2 * 1024 * 1024) throw new Error('Pictures can be up to 2 MB.');
  const path = `${me}/${randomUUID().toLowerCase()}.jpg`;
  const { error } = await supabase.storage.from('avatars').upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(error.message);
  const old = paths.get(me);
  const { error: e2 } = await supabase.rpc('set_avatar', { p_path: path });
  if (e2) throw new Error(e2.message);
  if (old) supabase.storage.from('avatars').remove([old]);
  paths.set(me, path);
  return path;
}

export async function removeAvatar(me: string) {
  if (!supabase) return;
  const old = paths.get(me);
  await supabase.rpc('set_avatar', { p_path: null });
  if (old) await supabase.storage.from('avatars').remove([old]);
  paths.set(me, null);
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

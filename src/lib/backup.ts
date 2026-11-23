// Encrypted progress backup on the device: keeps the backup key in secure storage, turns
// encryption on/off, unlocks on a new phone, and tells sync which mode to use.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { DEFAULT_KDF, fromRecoveryKey, newBackupKey, openSnapshot, sealSnapshot, toRecoveryKey, unwrapKey, wrapKey, type Kdf, type SealedSnapshot } from '@/lib/backup-core';
import { fromB64, toB64 } from '@/lib/e2ee-core';
import { supabase } from '@/lib/supabase';

const name = (uid: string) => `ascend_backup_${uid.replace(/-/g, '')}`;
const web = Platform.OS === 'web';
async function getLocal(uid: string) {
  const v = web ? globalThis.localStorage?.getItem(name(uid)) ?? null : await SecureStore.getItemAsync(name(uid));
  return v ? fromB64(v) : null;
}
async function setLocal(uid: string, key: Uint8Array | null) {
  if (!key) { if (web) globalThis.localStorage?.removeItem(name(uid)); else await SecureStore.deleteItemAsync(name(uid)); return; }
  if (web) globalThis.localStorage?.setItem(name(uid), toB64(key));
  else await SecureStore.setItemAsync(name(uid), toB64(key), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}

export type BackupMode = { kind: 'plain' } | { kind: 'encrypted'; key: Uint8Array } | { kind: 'locked' };
let cache: { uid: string; mode: BackupMode } | null = null;

/** plain: no encryption set up · encrypted: key on this device · locked: encrypted, but this device needs the passphrase. */
export async function backupMode(uid: string): Promise<BackupMode> {
  if (cache?.uid === uid) return cache.mode;
  const key = await getLocal(uid);
  let mode: BackupMode;
  if (key) mode = { kind: 'encrypted', key };
  else {
    const { data, error } = await supabase!.from('backup_keys').select('user_id').eq('user_id', uid).maybeSingle();
    if (error) throw new Error(error.message);
    mode = data ? { kind: 'locked' } : { kind: 'plain' };
  }
  cache = { uid, mode };
  return mode;
}

/** What sync uploads: an encrypted envelope, plaintext, or nothing (locked: never overwrite). */
export async function sealForUpload(uid: string, data: unknown): Promise<{ data: unknown; enc: null } | { data: null; enc: SealedSnapshot } | null> {
  const m = await backupMode(uid);
  if (m.kind === 'locked') return null;
  if (m.kind === 'encrypted') return { data: null, enc: sealSnapshot(m.key, uid, data) };
  return { data, enc: null };
}

/** Turn on encryption. Returns the recovery key to show once. */
export async function enableEncryptedBackup(uid: string, passphrase: string, snapshot: unknown) {
  if (passphrase.length < 10) throw new Error('Use at least 10 characters.');
  const key = newBackupKey();
  const stored = await wrapKey(key, passphrase, DEFAULT_KDF);
  const { error } = await supabase!.from('backup_keys').upsert({ user_id: uid, wrapped: stored.wrapped, salt: stored.salt, kdf: stored.kdf, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  await setLocal(uid, key);
  cache = { uid, mode: { kind: 'encrypted', key } };
  // Replace the plaintext backup right away.
  const { error: e2 } = await supabase!.from('user_snapshots').upsert({ user_id: uid, data: null, enc: sealSnapshot(key, uid, snapshot), updated_at: new Date().toISOString() });
  if (e2) throw new Error(e2.message);
  return toRecoveryKey(key);
}

async function storedKey(uid: string) {
  const { data, error } = await supabase!.from('backup_keys').select('wrapped, salt, kdf').eq('user_id', uid).maybeSingle();
  if (error || !data) throw new Error(error?.message ?? 'No encrypted backup on this account.');
  return data as { wrapped: string; salt: string; kdf: Kdf };
}

/** Unlock on this device with the passphrase or the recovery key. Returns the decrypted snapshot (if any). */
export async function unlockBackup(uid: string, secret: { passphrase?: string; recovery?: string }) {
  const key = secret.recovery ? fromRecoveryKey(secret.recovery) : await unwrapKey(await storedKey(uid), secret.passphrase ?? '');
  const { data } = await supabase!.from('user_snapshots').select('enc').eq('user_id', uid).maybeSingle();
  const snapshot = data?.enc ? openSnapshot(key, uid, data.enc as SealedSnapshot) : null; // also proves a recovery key is right
  await setLocal(uid, key);
  cache = { uid, mode: { kind: 'encrypted', key } };
  return snapshot;
}

export async function changePassphrase(uid: string, passphrase: string) {
  const m = await backupMode(uid);
  if (m.kind !== 'encrypted') throw new Error('Unlock your backup first.');
  if (passphrase.length < 10) throw new Error('Use at least 10 characters.');
  const stored = await wrapKey(m.key, passphrase, DEFAULT_KDF);
  const { error } = await supabase!.from('backup_keys').upsert({ user_id: uid, ...stored, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/** Show the recovery key again (only after re-entering the passphrase). */
export async function revealRecoveryKey(uid: string, passphrase: string) {
  return toRecoveryKey(await unwrapKey(await storedKey(uid), passphrase));
}

/** Turn encryption off: the next backup is stored readable by the server again. */
export async function disableEncryptedBackup(uid: string, snapshot: unknown) {
  const { error } = await supabase!.from('user_snapshots').upsert({ user_id: uid, data: snapshot, enc: null, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  await supabase!.from('backup_keys').delete().eq('user_id', uid);
  await setLocal(uid, null);
  cache = { uid, mode: { kind: 'plain' } };
}

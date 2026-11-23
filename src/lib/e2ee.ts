// Device-side key management for end-to-end encrypted chats.
//
// * Private keys are created on this device and stored in the OS keychain / keystore
//   (expo-secure-store, "this device only" — not synced to iCloud/Google backups). They are never
//   sent to the server, never logged, and never kept in app state.
// * On the web there is no keychain: keys live in this browser's local storage, which is weaker
//   (any script running on the page could read them). The Security screen says so.
// * Public keys are published to the server's key directory. Other people's apps remember which
//   keys they have seen for you (trust on first use) and show a notice when they change.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import {
  decryptMessage, devicePublic, encryptMessage, keySetFingerprint, newDevice, safetyNumber, setRandomSource,
  type DevicePublic, type DeviceSecret, type Envelope, type Payload,
} from '@/lib/e2ee-core';
import { supabase } from '@/lib/supabase';

setRandomSource((n) => Crypto.getRandomValues(new Uint8Array(n)));

const ARCHIVE_MAX = 12; // rotated-out keys kept so older messages still open (user can erase them)
const keyName = (uid: string, what: string) => `ascend_e2ee_${uid.replace(/-/g, '')}_${what}`;
const web = Platform.OS === 'web';

async function secureGet(k: string) {
  if (web) { try { return globalThis.localStorage?.getItem(k) ?? null; } catch { return null; } }
  return SecureStore.getItemAsync(k);
}
async function secureSet(k: string, v: string) {
  if (web) { globalThis.localStorage?.setItem(k, v); return; }
  await SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}
async function secureDel(k: string) {
  if (web) { globalThis.localStorage?.removeItem(k); return; }
  await SecureStore.deleteItemAsync(k);
}

export const keyStorageKind = web ? 'browser storage (weaker)' : Platform.OS === 'ios' ? 'iOS Keychain (this device only)' : 'Android Keystore-backed secure storage';

// ---- this device ----------------------------------------------------------------------------------
let cached: { uid: string; device: DeviceSecret; archive: DeviceSecret[] } | null = null;
let ensuring: Promise<DeviceSecret> | null = null;

async function load(uid: string) {
  if (cached?.uid === uid) return cached;
  const raw = await secureGet(keyName(uid, 'device'));
  const arch = await secureGet(keyName(uid, 'archive'));
  const device = raw ? (JSON.parse(raw) as DeviceSecret) : null;
  const archive = arch ? (JSON.parse(arch) as DeviceSecret[]) : [];
  if (device) cached = { uid, device, archive };
  return device ? cached : null;
}

/** This device's encryption identity, created and registered on first use. */
export function ensureDevice(uid: string): Promise<DeviceSecret> {
  if (!ensuring) {
    ensuring = (async () => {
      let st = await load(uid);
      if (!st) {
        const device = newDevice();
        await secureSet(keyName(uid, 'device'), JSON.stringify(device));
        cached = st = { uid, device, archive: [] };
      }
      const p = devicePublic(st.device);
      const { error } = await supabase!.rpc('register_device', { p_device: st.device.id, p_dh: p.dh_pub, p_sign: p.sign_pub });
      if (error && /signed out of encrypted chat/.test(error.message)) {
        // This device was revoked elsewhere (or exceeded the device limit): start fresh with new keys.
        await rotateDeviceKeys(uid, { keepOld: true, skipRevoke: true });
        return cached!.device;
      }
      if (error) throw new Error(error.message);
      return st.device;
    })().finally(() => { ensuring = null; });
  }
  return ensuring;
}

export async function currentDevice(uid: string) { return (await load(uid))?.device ?? null; }
const allMyKeys = async (uid: string) => { const st = await load(uid); return st ? [st.device, ...st.archive] : []; };

/**
 * Key rotation: create a new device key pair, publish it, revoke the old one on the server. Old
 * private keys are archived so history still opens, unless keepOld is false (better forward secrecy:
 * older messages on this device become unreadable).
 */
export async function rotateDeviceKeys(uid: string, { keepOld = true, skipRevoke = false } = {}) {
  const st = await load(uid);
  const fresh = newDevice();
  const p = devicePublic(fresh);
  const { error } = await supabase!.rpc('register_device', { p_device: fresh.id, p_dh: p.dh_pub, p_sign: p.sign_pub });
  if (error) throw new Error(error.message);
  if (st && !skipRevoke) await supabase!.rpc('revoke_device', { p_device: st.device.id });
  const archive = keepOld && st ? [st.device, ...st.archive].slice(0, ARCHIVE_MAX) : [];
  await secureSet(keyName(uid, 'device'), JSON.stringify(fresh));
  await secureSet(keyName(uid, 'archive'), JSON.stringify(archive));
  cached = { uid, device: fresh, archive };
  pubCache.clear();
}

/** Erase rotated-out keys from this device (messages they protected can no longer be opened here). */
export async function eraseOldKeys(uid: string) {
  const st = await load(uid);
  if (!st) return;
  await secureSet(keyName(uid, 'archive'), '[]');
  cached = { ...st, archive: [] };
}

/** Forget this device's keys entirely (on sign-out). The server-side device is revoked. */
export async function forgetDevice(uid: string) {
  const st = await load(uid);
  if (st) await supabase?.rpc('revoke_device', { p_device: st.device.id });
  await secureDel(keyName(uid, 'device'));
  await secureDel(keyName(uid, 'archive'));
  cached = null;
}

export async function archivedKeyCount(uid: string) { return (await load(uid))?.archive.length ?? 0; }

// ---- public key directory ---------------------------------------------------------------------
const pubCache = new Map<string, { user_id: string; sign_pub: string }>();
async function senderKey(deviceId: string) {
  const hit = pubCache.get(deviceId);
  if (hit) return hit;
  const { data } = await supabase!.rpc('device_key', { p_device: deviceId });
  const row = (data as { user_id: string; sign_pub: string }[] | null)?.[0];
  if (row) pubCache.set(deviceId, row);
  return row ?? null;
}

export async function conversationDevices(conversation: string) {
  const { data, error } = await supabase!.rpc('conversation_devices', { c: conversation });
  if (error) throw new Error(error.message);
  return (data ?? []) as DevicePublic[];
}

// ---- trust on first use: notice when someone's keys change ------------------------------------
const SEEN = (uid: string) => `ascend-e2ee-seen-${uid}`;
export async function checkKeyChanges(uid: string, devices: DevicePublic[]) {
  const seen: Record<string, string> = JSON.parse((await AsyncStorage.getItem(SEEN(uid))) ?? '{}');
  const byUser = new Map<string, DevicePublic[]>();
  for (const d of devices) if (d.user_id !== uid) byUser.set(d.user_id, [...(byUser.get(d.user_id) ?? []), d]);
  const changed: string[] = [];
  for (const [user, ds] of byUser) {
    const fp = keySetFingerprint(user, ds);
    if (seen[user] && seen[user] !== fp) changed.push(user);
    seen[user] = fp;
  }
  await AsyncStorage.setItem(SEEN(uid), JSON.stringify(seen));
  return changed;
}

// ---- encrypt / decrypt ------------------------------------------------------------------------------
export async function seal(uid: string, conversation: string, payload: Payload): Promise<{ env: Envelope; changed: string[] }> {
  const device = await ensureDevice(uid);
  let recipients = await conversationDevices(conversation);
  if (!recipients.some((r) => r.device_id === device.id)) { pubCache.clear(); recipients = await conversationDevices(conversation); }
  const others = recipients.filter((r) => r.user_id !== uid);
  if (!others.length) throw new Error('The other person hasn’t opened encrypted chat on any device yet, so a message can’t be encrypted for them. Ask them to open the app.');
  const changed = await checkKeyChanges(uid, recipients);
  return { env: encryptMessage({ conversation, senderUserId: uid, device, recipients, payload }), changed };
}

export type Opened = { ok: true; payload: Payload } | { ok: false; reason: string };
const openCache = new Map<string, Opened>();

export async function open(uid: string, conversation: string, msg: { id: number; sender_id: string; enc: Envelope; edited_at?: string | null }): Promise<Opened> {
  const ck = `${msg.id}:${msg.edited_at ?? ''}`;
  const hit = openCache.get(ck);
  if (hit) return hit;
  let out: Opened;
  try {
    const sk = await senderKey(msg.enc.sd);
    if (!sk || sk.user_id !== msg.sender_id) out = { ok: false, reason: 'Unknown sender device — message not trusted.' };
    else out = { ok: true, payload: decryptMessage({ conversation, senderUserId: msg.sender_id, senderSignPub: sk.sign_pub, devices: await allMyKeys(uid), env: msg.enc }) };
  } catch (e) {
    const r = (e as { reason?: string }).reason;
    out = { ok: false, reason: r === 'not-for-this-device' ? 'Sent before this device joined encrypted chat.' : r === 'bad-signature' ? 'Couldn’t verify who sent this — not shown.' : 'Couldn’t decrypt this message.' };
  }
  openCache.set(ck, out);
  return out;
}

/** Safety number between me and one other member of a conversation. */
export async function safetyNumberWith(uid: string, conversation: string, other: string) {
  await ensureDevice(uid);
  const devices = await conversationDevices(conversation);
  return {
    number: safetyNumber({ userId: uid, devices: devices.filter((d) => d.user_id === uid) }, { userId: other, devices: devices.filter((d) => d.user_id === other) }),
    myDevices: devices.filter((d) => d.user_id === uid).length,
    theirDevices: devices.filter((d) => d.user_id === other).length,
  };
}

// End-to-end encryption core for ASCEND chats. Pure functions, no platform code, so it can be
// unit-tested in Node (tests/e2ee.test.ts) and reviewed on its own.
//
// Primitives (all from the independently audited @noble libraries — no home-made ciphers):
//   X25519 key agreement · HKDF-SHA-256 · XChaCha20-Poly1305 AEAD · Ed25519 signatures.
//
// Construction ("ascend-e2ee/v1", a multi-recipient sealed envelope, similar in spirit to age/HPKE):
//   1. The sender picks a fresh random 32-byte message key K and encrypts the padded JSON payload
//      with XChaCha20-Poly1305 under K. The associated data binds conversation, sender and device.
//   2. A fresh ephemeral X25519 key pair (one per message) is combined with every recipient device's
//      public X25519 key; HKDF turns each shared secret into a wrapping key that encrypts K.
//      Recipients are all active devices of all current members, including the sender's own.
//   3. The sender's device signs a digest of the whole envelope with its Ed25519 key, so recipients
//      know which device sent it and that nothing (including the recipient list) was changed.
//
// What this gives: the server stores only ciphertext; only devices that were members at send time
// can decrypt; removed members get no keys for later messages; new members get no keys for older
// ones; tampering and sender forgery are detected.
// What it does NOT give (unlike the Signal double ratchet / MLS): per-message forward secrecy and
// post-compromise security for the recipient side. If a device's private X25519 key is stolen, past
// messages addressed to it can be decrypted. Rotating device keys (and erasing old ones) limits that.
// See SECURITY.md for the full threat model and the upgrade path to libsignal / MLS.

import { ed25519, x25519 } from '@noble/curves/ed25519';
import { xchacha20poly1305 } from '@noble/ciphers/chacha';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';

export const E2EE_VERSION = 1;
export const ALG = 'x25519-hkdf-sha256/xchacha20poly1305/ed25519';
const enc = new TextEncoder();
const dec = new TextDecoder();

// ---- randomness (injected on React Native, WebCrypto elsewhere) --------------------------------
let rng: (n: number) => Uint8Array = (n) => {
  const g = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (!g?.getRandomValues) throw new Error('No secure random source available');
  return g.getRandomValues(new Uint8Array(n));
};
/** Use a platform CSPRNG (expo-crypto on React Native). */
export function setRandomSource(fn: (n: number) => Uint8Array) { rng = fn; }
export const randomBytes = (n: number) => {
  const b = rng(n);
  if (!(b instanceof Uint8Array) || b.length !== n) throw new Error('bad random source');
  return b;
};

// ---- encoding ----------------------------------------------------------------------------------
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toB64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
    const t = (a << 16) | (b << 8) | c;
    out += B64[(t >> 18) & 63] + B64[(t >> 12) & 63] + (i + 1 < bytes.length ? B64[(t >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[t & 63] : '=');
  }
  return out;
}
export function fromB64(s: string): Uint8Array {
  const clean = s.replace(/=+$/, '');
  if (/[^A-Za-z0-9+/]/.test(clean)) throw new Error('bad base64');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const t = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1] ?? 'A') << 12) | ((i + 2 < clean.length ? B64.indexOf(clean[i + 2]) : 0) << 6) | (i + 3 < clean.length ? B64.indexOf(clean[i + 3]) : 0);
    out[o++] = (t >> 16) & 255;
    if (i + 2 < clean.length) out[o++] = (t >> 8) & 255;
    if (i + 3 < clean.length) out[o++] = t & 255;
  }
  return out;
}
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

// ---- device identity ---------------------------------------------------------------------------
export type DeviceSecret = { id: string; dhPriv: string; signPriv: string; created: string };
export type DevicePublic = { device_id: string; user_id: string; dh_pub: string; sign_pub: string };

function uuid4() {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** A new device: random id, X25519 key for receiving, Ed25519 key for signing. */
export function newDevice(): DeviceSecret {
  return { id: uuid4(), dhPriv: toB64(randomBytes(32)), signPriv: toB64(randomBytes(32)), created: new Date().toISOString() };
}
export function devicePublic(d: DeviceSecret) {
  return { dh_pub: toB64(x25519.getPublicKey(fromB64(d.dhPriv))), sign_pub: toB64(ed25519.getPublicKey(fromB64(d.signPriv))) };
}

// ---- envelopes ----------------------------------------------------------------------------------
export type Envelope = {
  v: number; alg: string;
  sd: string;                             // sender device id
  e: string;                              // ephemeral X25519 public key
  n: string; c: string;                   // content nonce + ciphertext
  k: Record<string, { n: string; w: string }>; // wrapped message key per recipient device
  sig: string;                            // Ed25519 signature by the sender device
};

/** Decrypted message content. */
export type Payload = {
  t: 'text' | 'image' | 'file' | 'progress' | 'achievement' | 'challenge';
  b: string;                              // text (or caption)
  d?: Record<string, unknown>;
  f?: { path: string; key: string; n: string; name: string; size: number; mime: string; w?: number; h?: number };
  q?: { id: number; s: string };          // quoted reply snippet
};

const aad = (conv: string, sender: string, device: string) => enc.encode(`ascend-e2ee/v1|${conv}|${sender}|${device}`);
const wrapInfo = (conv: string, device: string) => enc.encode(`ascend-e2ee/v1 wrap|${conv}|${device}`);

function digest(conv: string, sender: string, env: Omit<Envelope, 'sig'>) {
  const keys = Object.keys(env.k).sort().map((d) => `${d}:${env.k[d].n}:${env.k[d].w}`).join(',');
  return sha256(enc.encode(`ascend-e2ee/v1|${env.alg}|${conv}|${sender}|${env.sd}|${env.e}|${env.n}|${env.c}|${keys}`));
}

// Pad to a multiple of 128 bytes so message length leaks less. JSON.parse ignores trailing spaces.
function pad(s: string) {
  const bytes = enc.encode(s);
  const len = Math.ceil((bytes.length + 1) / 128) * 128;
  const out = new Uint8Array(len).fill(0x20);
  out.set(bytes);
  return out;
}

export function encryptMessage(opts: { conversation: string; senderUserId: string; device: DeviceSecret; recipients: DevicePublic[]; payload: Payload }): Envelope {
  const { conversation, senderUserId, device, recipients, payload } = opts;
  if (!recipients.length) throw new Error('No recipient devices');
  if (!recipients.some((r) => r.device_id === device.id)) throw new Error('Sender device must be a recipient (to read your own messages)');
  const K = randomBytes(32);
  const n = randomBytes(24);
  const c = xchacha20poly1305(K, n, aad(conversation, senderUserId, device.id)).encrypt(pad(JSON.stringify(payload)));
  const ePriv = randomBytes(32);
  const ePub = x25519.getPublicKey(ePriv);
  const k: Envelope['k'] = {};
  for (const r of recipients) {
    const rPub = fromB64(r.dh_pub);
    const shared = x25519.getSharedSecret(ePriv, rPub);
    const wk = hkdf(sha256, shared, concat(ePub, rPub), wrapInfo(conversation, r.device_id), 32);
    const wn = randomBytes(24);
    k[r.device_id] = { n: toB64(wn), w: toB64(xchacha20poly1305(wk, wn).encrypt(K)) };
    shared.fill(0); wk.fill(0);
  }
  ePriv.fill(0);
  const body: Omit<Envelope, 'sig'> = { v: E2EE_VERSION, alg: ALG, sd: device.id, e: toB64(ePub), n: toB64(n), c: toB64(c), k };
  const sig = ed25519.sign(digest(conversation, senderUserId, body), fromB64(device.signPriv));
  K.fill(0);
  return { ...body, sig: toB64(sig) };
}

export class DecryptError extends Error {
  reason: 'not-for-this-device' | 'bad-signature' | 'unknown-sender-device' | 'corrupt';
  constructor(reason: DecryptError['reason'], message?: string) { super(message ?? reason); this.reason = reason; }
}

/**
 * Decrypt with any of this person's device keys (current first, then archived ones for history).
 * senderSignPub must come from the server's key directory for (senderUserId, env.sd).
 */
export function decryptMessage(opts: { conversation: string; senderUserId: string; senderSignPub: string; devices: DeviceSecret[]; env: Envelope }): Payload {
  const { conversation, senderUserId, senderSignPub, devices, env } = opts;
  if (!env || env.v !== E2EE_VERSION || env.alg !== ALG) throw new DecryptError('corrupt', 'Unsupported message format');
  const { sig, ...body } = env;
  let ok = false;
  try { ok = ed25519.verify(fromB64(sig), digest(conversation, senderUserId, body), fromB64(senderSignPub)); } catch { ok = false; }
  if (!ok) throw new DecryptError('bad-signature', 'Signature check failed');
  const mine = devices.find((d) => env.k[d.id]);
  if (!mine) throw new DecryptError('not-for-this-device', 'This device was not a recipient');
  try {
    const myPriv = fromB64(mine.dhPriv);
    const myPub = x25519.getPublicKey(myPriv);
    const ePub = fromB64(env.e);
    const shared = x25519.getSharedSecret(myPriv, ePub);
    const wk = hkdf(sha256, shared, concat(ePub, myPub), wrapInfo(conversation, mine.id), 32);
    const K = xchacha20poly1305(wk, fromB64(env.k[mine.id].n)).decrypt(fromB64(env.k[mine.id].w));
    const plain = xchacha20poly1305(K, fromB64(env.n), aad(conversation, senderUserId, env.sd)).decrypt(fromB64(env.c));
    shared.fill(0); wk.fill(0); K.fill(0);
    const p = JSON.parse(dec.decode(plain)) as Payload;
    if (typeof p?.t !== 'string' || typeof p?.b !== 'string') throw new Error('bad payload');
    return p;
  } catch (e) {
    if (e instanceof DecryptError) throw e;
    throw new DecryptError('corrupt', 'Could not decrypt');
  }
}

// ---- files ----------------------------------------------------------------------------------------
/** Encrypt a file with a fresh key; the key travels inside the (encrypted) message payload. */
export function encryptFile(bytes: Uint8Array) {
  const key = randomBytes(32), n = randomBytes(24);
  const data = xchacha20poly1305(key, n).encrypt(bytes);
  return { data, key: toB64(key), n: toB64(n) };
}
export function decryptFile(data: Uint8Array, key: string, n: string) {
  return xchacha20poly1305(fromB64(key), fromB64(n)).decrypt(data);
}

// ---- verification ---------------------------------------------------------------------------------
/** Fingerprint of one person's active device keys (changes when they add, remove or rotate a device). */
export function keySetFingerprint(userId: string, devices: { device_id: string; dh_pub: string; sign_pub: string }[]) {
  const lines = devices.map((d) => `${d.device_id}:${d.dh_pub}:${d.sign_pub}`).sort().join('\n');
  return toB64(sha256(enc.encode(`ascend-keys/v1|${userId}|${lines}`)));
}

/**
 * Safety number for two people: 60 digits (12 groups of 5) that both apps show identically.
 * If they match when compared in person or over a call, nobody is intercepting the keys.
 */
export function safetyNumber(a: { userId: string; devices: DevicePublic[] }, b: { userId: string; devices: DevicePublic[] }) {
  const part = (x: { userId: string; devices: DevicePublic[] }) => {
    let h: Uint8Array = enc.encode(keySetFingerprint(x.userId, x.devices));
    for (let i = 0; i < 1024; i++) h = sha256(h); // slow down brute-forcing a colliding key set
    let digits = '';
    for (let i = 0; i < 30; i += 5) {
      const v = ((h[i] * 2 ** 32) + ((h[i + 1] << 24) >>> 0) + (h[i + 2] << 16) + (h[i + 3] << 8) + h[i + 4]) % 100000;
      digits += String(v).padStart(5, '0');
    }
    return digits;
  };
  const [first, second] = [a, b].sort((x, y) => (x.userId < y.userId ? -1 : 1));
  const all = part(first) + part(second);
  return all.match(/.{5}/g)!.join(' ');
}

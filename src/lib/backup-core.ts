// Encrypted progress backups — pure functions (tested in tests/backup.test.ts).
//
// A random 32-byte backup key encrypts the whole progress snapshot with XChaCha20-Poly1305.
// The backup key is stored on the server only after being wrapped (encrypted) with a key derived
// from the person's passphrase using scrypt — so the server never sees the passphrase, the backup
// key or the progress data. A recovery key (the raw backup key, shown once) is the fallback.
// Forgetting both means the backup cannot be recovered by anyone, including ASCEND.
import { xchacha20poly1305 } from '@noble/ciphers/chacha';
import { scryptAsync } from '@noble/hashes/scrypt';

import { fromB64, randomBytes, toB64 } from './e2ee-core.ts';

export type Kdf = { alg: 'scrypt'; N: number; r: number; p: number };
export const DEFAULT_KDF: Kdf = { alg: 'scrypt', N: 2 ** 15, r: 8, p: 1 };
export type SealedSnapshot = { v: 1; n: string; c: string };

const enc = new TextEncoder();
const dec = new TextDecoder();

export const newBackupKey = () => randomBytes(32);

export async function deriveKek(passphrase: string, salt: Uint8Array, kdf: Kdf = DEFAULT_KDF) {
  if (kdf.alg !== 'scrypt' || kdf.N < 2 ** 14 || kdf.r < 8) throw new Error('Unsupported key settings');
  return scryptAsync(enc.encode(passphrase.normalize('NFKC')), salt, { N: kdf.N, r: kdf.r, p: kdf.p, dkLen: 32 });
}

/** Wrap the backup key with a passphrase. Returns what is stored on the server. */
export async function wrapKey(key: Uint8Array, passphrase: string, kdf: Kdf = DEFAULT_KDF) {
  const salt = randomBytes(16);
  const kek = await deriveKek(passphrase, salt, kdf);
  const n = randomBytes(24);
  const w = xchacha20poly1305(kek, n).encrypt(key);
  kek.fill(0);
  return { wrapped: toB64(n) + '.' + toB64(w), salt: toB64(salt), kdf };
}

/** Unwrap with the passphrase; throws "Wrong passphrase" if it doesn't match. */
export async function unwrapKey(stored: { wrapped: string; salt: string; kdf: Kdf }, passphrase: string) {
  const [n, w] = stored.wrapped.split('.');
  const kek = await deriveKek(passphrase, fromB64(stored.salt), stored.kdf);
  try { return xchacha20poly1305(kek, fromB64(n)).decrypt(fromB64(w)); } catch { throw new Error('Wrong passphrase'); } finally { kek.fill(0); }
}

export function sealSnapshot(key: Uint8Array, userId: string, data: unknown): SealedSnapshot {
  const n = randomBytes(24);
  const c = xchacha20poly1305(key, n, enc.encode(`ascend-backup/v1|${userId}`)).encrypt(enc.encode(JSON.stringify(data)));
  return { v: 1, n: toB64(n), c: toB64(c) };
}
export function openSnapshot<T = unknown>(key: Uint8Array, userId: string, s: SealedSnapshot): T {
  try { return JSON.parse(dec.decode(xchacha20poly1305(key, fromB64(s.n), enc.encode(`ascend-backup/v1|${userId}`)).decrypt(fromB64(s.c)))) as T; }
  catch { throw new Error('This key doesn’t open the backup'); }
}

// Recovery key: the backup key as 52 base-32 characters in groups of 4 (easy to write down).
const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0, 1
export function toRecoveryKey(key: Uint8Array) {
  let bits = 0, val = 0, out = '';
  for (const b of key) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out.match(/.{1,4}/g)!.join('-');
}
export function fromRecoveryKey(code: string) {
  const clean = code.toUpperCase().replace(/[^A-Z2-9]/g, '');
  if (clean.length !== 52) throw new Error('A recovery key has 52 letters and numbers');
  const out = new Uint8Array(32);
  let bits = 0, val = 0, o = 0;
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('That isn’t a valid recovery key');
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { if (o < 32) out[o++] = (val >>> (bits - 8)) & 255; bits -= 8; }
  }
  return out;
}

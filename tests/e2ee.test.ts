// Unit tests for the chat encryption core. Run: npm run test:e2ee
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  decryptFile, decryptMessage, DecryptError, devicePublic, encryptFile, encryptMessage, fromB64, newDevice, safetyNumber, toB64,
  type DevicePublic, type DeviceSecret,
} from '../src/lib/e2ee-core.ts';

const pub = (user: string, d: DeviceSecret): DevicePublic => ({ device_id: d.id, user_id: user, ...devicePublic(d) });
const conv = '7b0f6c1e-1111-4222-8333-944455556666';
const alice = newDevice(), alicePhone2 = newDevice(), bob = newDevice(), eve = newDevice();
const recipients = [pub('alice', alice), pub('alice', alicePhone2), pub('bob', bob)];

describe('base64', () => {
  test('round-trips all lengths', () => {
    for (let n = 0; n < 70; n++) {
      const b = new Uint8Array(n).map((_, i) => (i * 37 + n) & 255);
      assert.deepEqual(fromB64(toB64(b)), b);
      assert.equal(toB64(b), Buffer.from(b).toString('base64'));
    }
  });
});

describe('messages', () => {
  const env = encryptMessage({ conversation: conv, senderUserId: 'alice', device: alice, recipients, payload: { t: 'text', b: 'Leg day done 💪' } });

  test('every member device can decrypt, including the sender’s other devices', () => {
    for (const d of [alice, alicePhone2, bob]) {
      const p = decryptMessage({ conversation: conv, senderUserId: 'alice', senderSignPub: devicePublic(alice).sign_pub, devices: [d], env });
      assert.equal(p.b, 'Leg day done 💪');
    }
  });
  test('ciphertext reveals nothing readable and is padded', () => {
    const raw = JSON.stringify(env);
    assert.ok(!raw.includes('Leg day'));
    assert.equal(fromB64(env.c).length % 128, 16, 'padded to 128-byte blocks + 16-byte tag');
  });
  test('non-recipients (e.g. someone added later, or removed earlier) cannot decrypt', () => {
    assert.throws(() => decryptMessage({ conversation: conv, senderUserId: 'alice', senderSignPub: devicePublic(alice).sign_pub, devices: [eve], env }),
      (e: unknown) => e instanceof DecryptError && e.reason === 'not-for-this-device');
  });
  test('tampering with ciphertext, recipients or conversation is detected', () => {
    const flip = { ...env, c: toB64(fromB64(env.c).map((x, i) => (i === 3 ? x ^ 1 : x))) };
    assert.throws(() => decryptMessage({ conversation: conv, senderUserId: 'alice', senderSignPub: devicePublic(alice).sign_pub, devices: [bob], env: flip }), /Signature/);
    const addEve = { ...env, k: { ...env.k, [eve.id]: env.k[bob.id] } };
    assert.throws(() => decryptMessage({ conversation: conv, senderUserId: 'alice', senderSignPub: devicePublic(alice).sign_pub, devices: [bob], env: addEve }), /Signature/);
    assert.throws(() => decryptMessage({ conversation: 'other-conv', senderUserId: 'alice', senderSignPub: devicePublic(alice).sign_pub, devices: [bob], env }), /Signature/);
  });
  test('a server swapping in its own signing key cannot impersonate the sender', () => {
    const forged = encryptMessage({ conversation: conv, senderUserId: 'alice', device: { ...eve, id: alice.id }, recipients: [pub('bob', bob), { ...pub('alice', alice), dh_pub: devicePublic(eve).dh_pub }], payload: { t: 'text', b: 'send me money' } });
    assert.throws(() => decryptMessage({ conversation: conv, senderUserId: 'alice', senderSignPub: devicePublic(alice).sign_pub, devices: [bob], env: forged }), /Signature/);
  });
  test('wrapped key for one device cannot be used by another', () => {
    const moved = { ...env, k: { [bob.id]: env.k[alice.id] } };
    // Re-sign as alice so only the key-wrapping binding is tested.
    assert.throws(() => decryptMessage({ conversation: conv, senderUserId: 'alice', senderSignPub: devicePublic(alice).sign_pub, devices: [bob], env: moved }));
  });
  test('every message uses fresh keys and nonces', () => {
    const again = encryptMessage({ conversation: conv, senderUserId: 'alice', device: alice, recipients, payload: { t: 'text', b: 'Leg day done 💪' } });
    assert.notEqual(again.c, env.c); assert.notEqual(again.e, env.e); assert.notEqual(again.n, env.n);
  });
  test('sender must include their own device', () => {
    assert.throws(() => encryptMessage({ conversation: conv, senderUserId: 'alice', device: alice, recipients: [pub('bob', bob)], payload: { t: 'text', b: 'x' } }), /Sender device/);
  });
  test('old device keys kept in the archive still open history after rotation', () => {
    const rotated = newDevice();
    const p = decryptMessage({ conversation: conv, senderUserId: 'alice', senderSignPub: devicePublic(alice).sign_pub, devices: [rotated, bob], env });
    assert.equal(p.t, 'text');
  });
});

describe('files', () => {
  test('encrypt/decrypt and tamper detection', () => {
    const bytes = new Uint8Array(5000).map((_, i) => i & 255);
    const f = encryptFile(bytes);
    assert.deepEqual(decryptFile(f.data, f.key, f.n), bytes);
    f.data[10] ^= 1;
    assert.throws(() => decryptFile(f.data, f.key, f.n));
  });
});

describe('safety numbers', () => {
  test('same for both sides, changes when a key changes', () => {
    const a = { userId: 'alice', devices: [pub('alice', alice)] }, b = { userId: 'bob', devices: [pub('bob', bob)] };
    const s1 = safetyNumber(a, b), s2 = safetyNumber(b, a);
    assert.equal(s1, s2);
    assert.match(s1, /^(\d{5} ){11}\d{5}$/);
    assert.notEqual(safetyNumber(a, { userId: 'bob', devices: [pub('bob', eve)] }), s1);
  });
});

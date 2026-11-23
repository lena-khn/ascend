// Unit tests for encrypted backups. Run: npm run test:e2ee
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { fromRecoveryKey, newBackupKey, openSnapshot, sealSnapshot, toRecoveryKey, unwrapKey, wrapKey, type Kdf } from '../src/lib/backup-core.ts';

const fast: Kdf = { alg: 'scrypt', N: 2 ** 14, r: 8, p: 1 };

describe('encrypted backups', () => {
  test('passphrase wraps and unwraps the key; wrong passphrase fails', async () => {
    const key = newBackupKey();
    const stored = await wrapKey(key, 'correct horse battery', fast);
    assert.ok(!stored.wrapped.includes(Buffer.from(key).toString('base64')));
    assert.deepEqual(await unwrapKey(stored, 'correct horse battery'), key);
    await assert.rejects(unwrapKey(stored, 'wrong horse battery'), /Wrong passphrase/);
  });
  test('snapshot round trip, bound to the account', () => {
    const key = newBackupKey();
    const s = sealSnapshot(key, 'user-1', { habits: [{ title: 'Pray Fajr' }], journal: 'private' });
    assert.ok(!JSON.stringify(s).includes('Fajr'));
    assert.equal(openSnapshot<{ journal: string }>(key, 'user-1', s).journal, 'private');
    assert.throws(() => openSnapshot(key, 'user-2', s), /doesn’t open/);
    assert.throws(() => openSnapshot(newBackupKey(), 'user-1', s), /doesn’t open/);
  });
  test('recovery key round trip and validation', () => {
    for (let i = 0; i < 20; i++) {
      const key = newBackupKey();
      const code = toRecoveryKey(key);
      assert.match(code, /^([A-Z2-9]{4}-){12}[A-Z2-9]{4}$/);
      assert.deepEqual(fromRecoveryKey(code.toLowerCase().replace(/-/g, ' ')), key);
    }
    assert.throws(() => fromRecoveryKey('ABCD'), /52/);
  });
  test('weak key-derivation settings are refused', async () => {
    await assert.rejects(unwrapKey({ wrapped: 'a.b', salt: 'AAAAAAAAAAAAAAAAAAAAAA==', kdf: { alg: 'scrypt', N: 1024, r: 8, p: 1 } }, 'x'), /Unsupported/);
  });
});

// Unit tests for the request time limits (src/lib/net.ts). Run: npm test
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { retriesFor, timeLimitFor, withTimeouts } from '../src/lib/net.ts';

const AUTH = 'https://x.supabase.co/auth/v1/token?grant_type=pkce';
const REST = 'https://x.supabase.co/rest/v1/profiles';
const STORAGE = 'https://x.supabase.co/storage/v1/object/avatars/a.png';
const noWait = async () => {};

/** A fetch that never answers until aborted (like Android with no network access). */
const hanging = (calls: { n: number }) => ((_: unknown, init?: RequestInit) => {
  calls.n++;
  return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
}) as typeof fetch;

describe('request time limits', () => {
  test('auth and database requests get a limit; uploads and others do not', () => {
    assert.equal(timeLimitFor(AUTH), 15_000);
    assert.equal(timeLimitFor(REST), 30_000);
    assert.equal(timeLimitFor(STORAGE), null);
    assert.equal(retriesFor(AUTH), 2);
    assert.equal(retriesFor(REST), 0);
  });

  test('a hanging auth request is retried, then reported as a timeout', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const calls = { n: 0 };
    const f = withTimeouts(hanging(calls), noWait);
    const result = f(AUTH, { method: 'POST' }).then(() => 'ok', (e: Error) => e.message);
    for (let i = 0; i < 3; i++) { await new Promise(setImmediate); t.mock.timers.tick(15_000); }
    assert.match(await result, /timed out after 15 s/);
    assert.equal(calls.n, 3);
  });

  test('a retry that gets an answer succeeds', async () => {
    let n = 0;
    const flaky = (async () => { if (n++ === 0) throw new TypeError('Network request failed'); return new Response('{}', { status: 200 }); }) as typeof fetch;
    const res = await withTimeouts(flaky, noWait)(AUTH);
    assert.equal(res.status, 200);
    assert.equal(n, 2);
  });

  test('server answers (even errors) are returned as-is, never retried', async () => {
    let n = 0;
    const bad = (async () => { n++; return new Response('{"error":"invalid"}', { status: 400 }); }) as typeof fetch;
    assert.equal((await withTimeouts(bad, noWait)(AUTH)).status, 400);
    assert.equal(n, 1);
  });

  test('requests without a limit pass straight through', async () => {
    let seen: RequestInit | undefined;
    const spy = (async (_: unknown, init?: RequestInit) => { seen = init; return new Response(''); }) as typeof fetch;
    const init = { method: 'PUT' };
    await withTimeouts(spy, noWait)(STORAGE, init);
    assert.equal(seen, init);
  });

  test('a caller cancelling is not retried', async () => {
    const calls = { n: 0 };
    const ctrl = new AbortController();
    const p = withTimeouts(hanging(calls), noWait)(AUTH, { signal: ctrl.signal });
    ctrl.abort();
    await assert.rejects(p);
    assert.equal(calls.n, 1);
  });
});

// Premium entitlements from Google Play (migration 20261202000000_premium_billing.sql). Run: npm run test:db
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, asService, fails, freshDb, user } from './harness.mjs';

let db, A, B;
before(async () => {
  db = await freshDb();
  A = await user(db, 'Ana', { ageDays: 30 });
  B = await user(db, 'Ben', { ageDays: 30 });
});

const inDays = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
const apply = (uid, token, state, expires, extra = {}) =>
  asService(db, `select * from public.billing_apply_play($1, $2, 'ascend_premium', $3, $4, $5, $6, $7, $8, $9, true)`,
    [uid, token, extra.plan ?? 'monthly', state, expires, extra.autoRenew ?? true, extra.linked ?? null, extra.order ?? null, extra.ack ?? false]);
const mine = async (uid) => (await as(db, uid, 'select * from public.entitlements'))[0];

describe('who can read and write entitlements', () => {
  test('users can read only their own entitlement', async () => {
    await apply(A, 'tok-a1', 'active', inDays(30));
    const rows = await as(db, A, 'select user_id, premium from public.entitlements');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].user_id, A);
    assert.equal(rows[0].premium, true);
    assert.equal((await as(db, B, 'select * from public.entitlements')).length, 0);
    assert.match(await fails(db, null, 'select * from public.entitlements'), /permission denied/);
  });

  test('users can never write an entitlement, not even their own', async () => {
    assert.match(await fails(db, B, `insert into public.entitlements (user_id, premium, status) values ($1, true, 'active')`, [B]), /permission denied/);
    assert.match(await fails(db, A, `update public.entitlements set expires_at = now() + interval '10 years' where user_id = $1`, [A]), /permission denied/);
    assert.match(await fails(db, A, 'delete from public.entitlements where user_id = $1', [A]), /permission denied/);
  });

  test('users cannot call the billing functions or see purchase tokens', async () => {
    assert.match(await fails(db, B, `select public.billing_apply_play($1, 'forged', 'ascend_premium', 'annual', 'active', now() + interval '1 year', true)`, [B]), /permission denied/);
    assert.match(await fails(db, B, `select public.billing_token_owner('tok-a1')`), /permission denied/);
    assert.match(await fails(db, B, `select public.billing_mark_acknowledged('tok-a1')`), /permission denied/);
    assert.match(await fails(db, B, 'select * from private.play_purchases'), /permission denied/);
  });

  test('premium_active reflects only the caller', async () => {
    assert.equal((await as(db, A, 'select public.premium_active() as p'))[0].p, true);
    assert.equal((await as(db, B, 'select public.premium_active() as p'))[0].p, false);
  });
});

describe('subscription lifecycle', () => {
  test('a token belongs to the first account that verified it', async () => {
    const C = await user(db, 'Cal');
    await apply(C, 'tok-c1', 'active', inDays(30));
    await assert.rejects(apply(B, 'tok-c1', 'active', inDays(30)), /another ASCEND account/);
    assert.equal((await mine(C)).premium, true);
    assert.equal(await mine(B), undefined);
  });

  test('cancelled keeps Premium until expiry; expired and on hold remove it', async () => {
    const D = await user(db, 'Dee');
    await apply(D, 'tok-d1', 'active', inDays(30));
    let e = await mine(D);
    assert.equal(e.premium, true);
    assert.equal(e.plan, 'monthly');
    assert.ok(e.since);

    await apply(D, 'tok-d1', 'canceled', inDays(10), { autoRenew: false });
    e = await mine(D);
    assert.equal(e.premium, true);
    assert.equal(e.status, 'canceled');
    assert.equal(e.auto_renewing, false);

    await apply(D, 'tok-d1', 'on_hold', inDays(-1));
    e = await mine(D);
    assert.equal(e.premium, false);
    assert.equal(e.status, 'on_hold');
    assert.equal(e.since, null);
  });

  test('grace period keeps Premium; revoked (refund) removes it at once', async () => {
    const E = await user(db, 'Eve');
    await apply(E, 'tok-e1', 'grace', inDays(3));
    assert.equal((await mine(E)).premium, true);
    await apply(E, 'tok-e1', 'revoked', inDays(3));
    assert.equal((await mine(E)).premium, false);
  });

  test('a stale "active" past its expiry date is not Premium', async () => {
    const F = await user(db, 'Fay');
    await apply(F, 'tok-f1', 'active', inDays(-2));
    assert.equal((await mine(F)).premium, false);
    assert.equal((await as(db, F, 'select public.premium_active() as p'))[0].p, false);
  });

  test('switching plans replaces the old token; the new plan wins', async () => {
    const G = await user(db, 'Gus');
    await apply(G, 'tok-g1', 'active', inDays(20), { plan: 'monthly' });
    await apply(G, 'tok-g2', 'active', inDays(365), { plan: 'annual', linked: 'tok-g1' });
    const e = await mine(G);
    assert.equal(e.premium, true);
    assert.equal(e.plan, 'annual');
    const [old] = await asService(db, `select public.billing_token_owner('tok-g1') as owner`);
    assert.equal(old.owner, G);
    const [{ state }] = (await db.query(`select state from private.play_purchases where purchase_token = 'tok-g1'`)).rows;
    assert.equal(state, 'replaced');
  });

  test('acknowledgement is recorded', async () => {
    await asService(db, `select public.billing_mark_acknowledged('tok-a1')`);
    const [{ acknowledged }] = (await db.query(`select acknowledged from private.play_purchases where purchase_token = 'tok-a1'`)).rows;
    assert.equal(acknowledged, true);
  });

  test('deleting the account removes its entitlement and tokens', async () => {
    const H = await user(db, 'Hal');
    await apply(H, 'tok-h1', 'active', inDays(30));
    await db.query('delete from auth.users where id = $1', [H]);
    assert.equal((await db.query('select count(*)::int as n from public.entitlements where user_id = $1', [H])).rows[0].n, 0);
    assert.equal((await db.query(`select count(*)::int as n from private.play_purchases where purchase_token = 'tok-h1'`)).rows[0].n, 0);
  });
});

describe('fair by design', () => {
  test('nothing that awards XP or ranks people reads Premium', async () => {
    const { rows } = await db.query(`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private')
         and (p.prosrc ilike '%entitlement%' or p.prosrc ilike '%play_purchases%' or p.prosrc ilike '%premium_active%')`);
    // check_promo_event: Premium popup analytics only accepts a 'subscribed' row for a verified entitlement.
    // points_status / set_look / avatar_info: Premium cosmetics only (may a Premium aura be shown?). Points come
    // from verified XP alone (private.points_earned never reads Premium; see points.test.mjs).
    const allowed = new Set(['billing_apply_play', 'billing_token_owner', 'billing_mark_acknowledged', 'entitlement_refresh', 'premium_active', 'check_promo_event', 'points_status', 'set_look', 'avatar_info']);
    assert.deepEqual(rows.map((r) => r.proname).filter((n) => !allowed.has(n)), []);
  });
});

// Premium popup config and analytics (migration 20261205000000_premium_promo.sql). Run: npm run test:db
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, asService, fails, freshDb, user } from './harness.mjs';

let db, A, B;
before(async () => {
  db = await freshDb();
  A = await user(db, 'Ana', { ageDays: 30 });
  B = await user(db, 'Ben', { ageDays: 30 });
});

describe('remote config', () => {
  test('ships a readable premium_popup row with the default mode', async () => {
    for (const uid of [null, A]) {
      const rows = await as(db, uid, `select value from public.remote_config where key = 'premium_popup'`);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].value.mode, 'four_daily');
      assert.equal(rows[0].value.enabled, true);
    }
  });

  test('clients can never change it', async () => {
    assert.match(await fails(db, A, `update public.remote_config set value = '{"enabled":false}' where key = 'premium_popup'`), /permission denied/);
    assert.match(await fails(db, A, `insert into public.remote_config (key, value) values ('x', '{}')`), /permission denied/);
    assert.match(await fails(db, null, `delete from public.remote_config`), /permission denied/);
  });

  test('the team can switch the mode without a release', async () => {
    await asService(db, `update public.remote_config set value = value || '{"mode":"every_open"}' where key = 'premium_popup'`);
    assert.equal((await as(db, A, `select value->>'mode' as m from public.remote_config where key = 'premium_popup'`))[0].m, 'every_open');
    await asService(db, `update public.remote_config set value = value || '{"mode":"four_daily"}' where key = 'premium_popup'`);
  });
});

describe('promo events', () => {
  test('users insert rows for themselves only', async () => {
    await as(db, A, `insert into public.premium_promo_events (event, mode, platform) values ('impression', 'four_daily', 'android')`);
    const rows = await asService(db, 'select user_id, event from public.premium_promo_events');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].user_id, A);
    assert.match(await fails(db, A, `insert into public.premium_promo_events (user_id, event) values ($1, 'impression')`, [B]), /permission denied/);
  });

  test('anonymous users cannot write, and nobody can read, change or delete', async () => {
    assert.match(await fails(db, null, `insert into public.premium_promo_events (event) values ('impression')`), /permission denied/);
    assert.match(await fails(db, A, 'select * from public.premium_promo_events'), /permission denied/);
    assert.match(await fails(db, A, `update public.premium_promo_events set event = 'subscribed'`), /permission denied/);
    assert.match(await fails(db, A, 'delete from public.premium_promo_events'), /permission denied/);
    assert.match(await fails(db, A, 'select * from private.premium_promo_funnel'), /permission denied/);
  });

  test('only known events are accepted', async () => {
    assert.match(await fails(db, A, `insert into public.premium_promo_events (event) values ('free_xp')`), /check/);
  });

  test('a subscription is only recorded once the server verified Premium', async () => {
    assert.match(await fails(db, B, `insert into public.premium_promo_events (event) values ('subscribed')`), /no active Premium/);
    await asService(db, `select * from public.billing_apply_play($1, 'tok-b', 'ascend_premium', 'monthly', 'active', now() + interval '30 days', true, null, null, false, true)`, [B]);
    await as(db, B, `insert into public.premium_promo_events (event, mode) values ('subscribed', 'four_daily')`);
    const f = (await db.query('select sum(impressions)::int as i, sum(subscriptions)::int as s from private.premium_promo_funnel')).rows; // the team, in the SQL editor
    assert.deepEqual(f[0], { i: 1, s: 1 });
  });
});

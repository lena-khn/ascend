// Analytics and error reports (supabase/migrations/20261209000000_app_telemetry.sql).
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, fails, freshDb, user } from './harness.mjs';

let db, A, B;
before(async () => {
  db = await freshDb();
  A = await user(db, 'Ana');
  B = await user(db, 'Ben');
});

const event = (uid, name, props = {}) => as(db, uid, `insert into public.app_events (name, props, platform) values ($1, $2, 'android')`, [name, JSON.stringify(props)]);

describe('app events', () => {
  test('signed-in people add their own events; nobody reads them through the app', async () => {
    await event(A, 'app_open');
    await event(A, 'habit_complete', { from: 'home' });
    assert.equal((await db.query(`select count(*)::int as n from public.app_events where user_id = $1`, [A])).rows[0].n, 2);
    assert.match(await fails(db, A, `select * from public.app_events`), /permission denied/);
    assert.match(await fails(db, null, `insert into public.app_events (name) values ('app_open')`), /permission denied/);
  });
  test('cannot write as someone else, or change and delete rows', async () => {
    await as(db, B, `insert into public.app_events (name) values ('app_open')`);
    assert.match(await fails(db, B, `insert into public.app_events (name, user_id) values ('app_open', $1)`, [A]), /permission denied/);
    assert.match(await fails(db, B, `insert into public.app_events (name, created_at) values ('app_open', now() - interval '2 hours')`), /permission denied/);
    assert.match(await fails(db, A, `update public.app_events set name = 'x'`), /permission denied/);
    assert.match(await fails(db, A, `delete from public.app_events`), /permission denied/);
  });
  test('names and sizes are checked', async () => {
    assert.match(await fails(db, A, `insert into public.app_events (name) values ('Bad Name!')`), /check/);
    assert.match(await fails(db, A, `insert into public.app_events (name, props) values ('x_big', $1)`, [JSON.stringify({ t: 'x'.repeat(2000) })]), /check/);
  });
  test('a clock far in the future is corrected; floods are dropped quietly', async () => {
    await as(db, A, `insert into public.app_events (name, at) values ('clock_test', now() + interval '3 days')`);
    const [r] = (await db.query(`select at <= now() + interval '1 minute' as ok from public.app_events where name = 'clock_test'`)).rows;
    assert.equal(r.ok, true);
    await db.query(`insert into public.app_events (user_id, name) select $1, 'flood' from generate_series(1, 600)`, [B]);
    await as(db, B, `insert into public.app_events (name) values ('after_flood')`); // no error...
    assert.equal((await db.query(`select count(*)::int as n from public.app_events where name = 'after_flood'`)).rows[0].n, 0); // ...but not stored
  });
});

describe('error reports and founder views', () => {
  test('errors are write-only too', async () => {
    await as(db, A, `insert into public.app_errors (message, stack, fatal, screen) values ('TypeError: x is undefined', 'at Home', true, '/')`);
    assert.match(await fails(db, A, `select * from public.app_errors`), /permission denied/);
    assert.match(await fails(db, A, `insert into public.app_errors (message) values ('')`), /check/);
  });
  test('reports are readable only outside the app', async () => {
    const rows = (await db.query(`select * from private.top_errors`)).rows;
    assert.equal(rows[0].message, 'TypeError: x is undefined');
    assert.ok((await db.query(`select * from private.active_users`)).rows.length >= 1);
    assert.match(await fails(db, A, `select * from private.top_errors`), /permission denied/);
  });
  test('deleting an account deletes its rows', async () => {
    await db.query(`delete from auth.users where id = $1`, [A]);
    assert.equal((await db.query(`select count(*)::int as n from public.app_events where user_id = $1`, [A])).rows[0].n, 0);
    assert.equal((await db.query(`select count(*)::int as n from public.app_errors where user_id = $1`, [A])).rows[0].n, 0);
  });
});

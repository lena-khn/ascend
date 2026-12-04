// Verified streaks and streak-gated community groups (supabase/migrations/20261208000000_streak_groups.sql).
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, fails, freshDb, user } from './harness.mjs';

let db, A, B, C, M;
before(async () => {
  db = await freshDb();
  [A, B, C, M] = [await user(db, 'Ana'), await user(db, 'Ben'), await user(db, 'Cleo'), await user(db, 'Mira')];
  await db.query(`update public.profiles set role = 'moderator' where id = $1`, [M]);
});

/** Habit XP on each of the given days ago (0 = today, UTC). */
const daysAgo = (uid, list, source = 'habit') => db.query(
  `insert into public.xp_events (user_id, day, amount, label, source, ref) select $1, (now() at time zone 'utc')::date - g, 10, 'x', $2, $3 || g from unnest($4::int[]) g`,
  [uid, source, `s-${uid}-${source}-`, list]);
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const status = async (uid) => (await as(db, uid, 'select * from public.server_create_status()'))[0];
const create = (uid, name) => as(db, uid, `select public.server_create($1, 'x', 'globe', '#FFFFFF', 'public') as id`, [name]);

describe('verified streak', () => {
  test('counts days in a row from habit XP; a gap breaks it; today not done yet is fine', async () => {
    await daysAgo(B, [...range(1, 10), ...range(12, 40)]); // yesterday back 10 days, then a gap
    assert.equal((await status(B)).streak, 10);
    await daysAgo(B, [0]);
    assert.equal((await status(B)).streak, 11);
  });
  test('only habit-type XP counts (not tasks or reflections)', async () => {
    await daysAgo(C, range(0, 40), 'task');
    assert.equal((await status(C)).streak, 0);
  });
  test('the public card always shows the verified streak', async () => {
    await as(db, B, `update public.profiles set crest = '{"level": 3, "streak": 999}' where id = $1`, [B]);
    const [p] = (await db.query(`select crest from public.profiles where id = $1`, [B])).rows;
    assert.equal(p.crest.streak, 11);
    assert.equal(p.crest.level, 3);
  });
});

describe('creating community groups', () => {
  test('under 7 days: join only', async () => {
    const st = await status(C);
    assert.equal(st.allowed, 0); assert.equal(st.can_create, false); assert.equal(st.next_at, 7);
    assert.match(await fails(db, C, `select public.server_create('Nope', 'x', 'globe', '#FFFFFF', 'public')`), /7-day streak/);
  });
  test('7 days: one group (20261210000000_groups_7_days); 60: three; 90: five', async () => {
    await daysAgo(A, range(0, 5));
    assert.equal((await status(A)).allowed, 0, '6 days is not enough');
    await daysAgo(A, range(6, 29));
    assert.deepEqual([(await status(A)).allowed, (await status(A)).next_at], [1, 60]);
    await create(A, 'First group');
    assert.match(await fails(db, A, `select public.server_create('Second', 'x', 'globe', '#FFFFFF', 'public')`), /Reach 60 days/);
    await daysAgo(A, range(30, 59));
    assert.equal((await status(A)).allowed, 3);
    await create(A, 'Second group'); await create(A, 'Third group');
    assert.match(await fails(db, A, `select public.server_create('Fourth', 'x', 'globe', '#FFFFFF', 'public')`), /Reach 90 days/);
    await daysAgo(A, range(60, 89));
    const st = await status(A);
    assert.equal(st.allowed, 5); assert.equal(st.next_at, null); assert.equal(st.owned, 3);
    await create(A, 'Fourth group');
  });
  test('moderators are exempt; existing groups are kept when a streak breaks', async () => {
    await create(M, 'Mod group');
    await db.query(`delete from public.xp_events where user_id = $1 and day >= (now() at time zone 'utc')::date - 1`, [A]);
    assert.equal((await status(A)).streak, 0);
    assert.equal((await db.query(`select count(*)::int as n from public.servers where owner = $1`, [A])).rows[0].n, 4);
  });
  test('the streak function is not callable directly', async () => {
    assert.match(await fails(db, C, 'select public.streak_days($1)', [A]), /permission denied/);
  });
});

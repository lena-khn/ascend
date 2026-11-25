// Quit Counter (migration 20261204000000_quit_counter.sql): RLS, once-only milestones and XP that
// never reaches rankings. Run: npm run test:db
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, fails, freshDb, user } from './harness.mjs';

let db, A, B;
before(async () => {
  db = await freshDb();
  A = await user(db, 'Ana', { ageDays: 30 });
  B = await user(db, 'Ben', { ageDays: 30 });
});

const addTimer = (uid, id, category = 'alcohol') => as(db, uid,
  `insert into public.quit_timers (id, category, title, goal, started_at) values ($1, $2, 'Alcohol', 'quit', now() - interval '8 days') returning id`, [id, category]);

describe('quit timers are private', () => {
  test('owner can create, read, edit and delete; nobody else sees them', async () => {
    await addTimer(A, 'timerA1');
    assert.equal((await as(db, A, 'select id from public.quit_timers')).length, 1);
    assert.equal((await as(db, B, 'select id from public.quit_timers')).length, 0);
    assert.equal((await as(db, null, 'select id from public.quit_timers').catch(() => [])).length, 0);
    // B can't edit or delete A's timer (RLS hides the row, so nothing changes).
    await as(db, B, `update public.quit_timers set title = 'x' where id = 'timerA1'`);
    await as(db, B, `delete from public.quit_timers where id = 'timerA1'`);
    assert.equal((await db.query(`select title from public.quit_timers where id = 'timerA1'`)).rows[0].title, 'Alcohol');
    await as(db, A, `update public.quit_timers set started_at = now() - interval '9 days' where id = 'timerA1'`);
  });
  test('nobody can write a row for someone else', async () => {
    assert.match(await fails(db, B, `insert into public.quit_timers (user_id, id, category, title, goal, started_at) values ($1, 'evil0001', 'gaming', 'x', 'quit', now())`, [A]), /row-level security/);
    assert.match(await fails(db, B, `insert into public.quit_milestones (user_id, timer_id, hours) values ($1, 'timerA1', 24)`, [A]), /row-level security|foreign key/);
  });
  test('periods and milestones follow the same rule', async () => {
    await as(db, A, `insert into public.quit_periods (timer_id, started_at, ended_at) values ('timerA1', now() - interval '20 days', now() - interval '9 days')`);
    await as(db, A, `insert into public.quit_milestones (timer_id, hours) values ('timerA1', 24), ('timerA1', 168)`);
    assert.equal((await as(db, B, 'select * from public.quit_periods')).length, 0);
    assert.equal((await as(db, B, 'select * from public.quit_milestones')).length, 0);
    assert.equal((await as(db, A, 'select * from public.quit_milestones')).length, 2);
  });
});

describe('milestones are recorded once', () => {
  test('the same milestone for the same timer can never be inserted twice', async () => {
    assert.match(await fails(db, A, `insert into public.quit_milestones (timer_id, hours) values ('timerA1', 24)`), /duplicate key/);
    await as(db, A, `insert into public.quit_milestones (timer_id, hours) values ('timerA1', 24) on conflict do nothing`);
    assert.equal((await as(db, A, `select * from public.quit_milestones where hours = 24`)).length, 1);
  });
  test('milestones cannot be edited (achieved_at stays real)', async () => {
    await fails(db, A, `update public.quit_milestones set achieved_at = now() - interval '1 year'`);
  });
});

describe('quit XP is personal, never ranked', () => {
  test('award_xp pays a quit milestone once and keeps it out of xp_events', async () => {
    const award = () => as(db, A, `select public.award_xp(50, 'Quit milestone: 7 days', 'quit', 'quit:c1:168') as g`);
    assert.equal((await award())[0].g, 50);
    assert.equal((await award())[0].g, 0);
    assert.equal((await as(db, A, `select count(*)::int as n from public.private_xp_events`))[0].n, 1);
    assert.equal((await db.query(`select count(*)::int as n from public.xp_events where source = 'quit' or ref like 'quit:%'`)).rows[0].n, 0);
    assert.equal((await as(db, B, `select count(*)::int as n from public.private_xp_events`))[0].n, 0);
  });
  test('amounts are bounded and refs must look like a quit milestone', async () => {
    assert.equal((await as(db, A, `select public.award_xp(9999, 'x', 'quit', 'quit:c1:720') as g`))[0].g, 150);
    assert.match(await fails(db, A, `select public.award_xp(10, 'x', 'quit', 'habit:abc:2026-01-01')`), /bad ref/);
  });
  test('leaderboards and lifetime XP do not include it', async () => {
    const board = await as(db, A, 'select coalesce(sum(xp), 0)::int as xp from public.weekly_leaderboard where id = $1', [A]);
    assert.equal(board[0].xp, 0);
    assert.equal((await db.query('select public.lifetime_xp($1) as xp', [A])).rows[0].xp, 0);
  });
  test('users cannot write the private ledger directly', async () => {
    await fails(db, A, `insert into public.private_xp_events (user_id, amount, label, source, ref) values ($1, 150, 'x', 'quit', 'quit:c1:999')`, [A]);
  });
});

describe('deleting', () => {
  test('quit_wipe removes every quit row of the caller only', async () => {
    await addTimer(B, 'timerB1', 'gaming');
    await as(db, A, 'select public.quit_wipe()');
    assert.equal((await db.query(`select count(*)::int as n from public.quit_timers where user_id = $1`, [A])).rows[0].n, 0);
    assert.equal((await db.query(`select count(*)::int as n from public.quit_milestones where user_id = $1`, [A])).rows[0].n, 0);
    assert.equal((await db.query(`select count(*)::int as n from public.quit_timers where user_id = $1`, [B])).rows[0].n, 1);
  });
});

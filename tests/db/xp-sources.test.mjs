// award_xp sources (supabase/migrations/20261206000000_xp_sources.sql): daily-bonus and streak XP
// count publicly within limits; recovery XP (self-control, urge) is never accepted by the server.
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, fails, freshDb, user } from './harness.mjs';

let db, A;
before(async () => {
  db = await freshDb();
  A = await user(db, 'Ana');
});

const award = async (amount, source, ref) => (await as(db, A, `select public.award_xp($1, 'x', $2, $3) as g`, [amount, source, ref]))[0].g;

describe('award_xp sources', () => {
  test('habit-day counts and stays inside the daily cap', async () => {
    assert.equal(await award(25, 'habit-day', 'allhabits:2026-12-06'), 25);
    assert.equal(await award(25, 'habit-day', 'allhabits:2026-12-06'), 0, 'once per ref');
    assert.equal(await award(300, 'habit', 'h-big'), 275, 'shares the 300/day cap');
    assert.equal(await award(25, 'habit-day', 'allhabits:2026-12-07'), 0, 'cap reached');
  });

  test('streak bonus is outside the daily cap but bounded', async () => {
    assert.equal(await award(75, 'streak', 'streak:h1:30:2026-11-01'), 75);
    assert.equal(await award(365, 'streak', 'streak:h1:365:2026-01-01'), 300, 'max 300 per award');
    assert.match(await fails(db, A, `select public.award_xp(10, 'x', 'streak', 'nope')`), /bad ref/);
  });

  test('recovery XP never reaches the public ledger', async () => {
    assert.match(await fails(db, A, `select public.award_xp(10, 'x', 'self-control', 'ctrl:a:7')`), /bad source/);
    assert.match(await fails(db, A, `select public.award_xp(10, 'x', 'urge', 'urge:1')`), /bad source/);
    const rows = await as(db, A, `select source from public.xp_events where source in ('self-control', 'urge')`);
    assert.equal(rows.length, 0);
  });
});

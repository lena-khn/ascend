// Unique usernames for every account (supabase/migrations/20261207000000_unique_usernames.sql).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, describe, test } from 'node:test';

import { as, fails, freshDb } from './harness.mjs';

let db;
before(async () => { db = await freshDb(); });

/** Sign-up without setting a username (the harness's user() sets one itself). */
async function signUp(name) {
  const id = randomUUID();
  await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, $2)`, [id, JSON.stringify({ name })]);
  const [p] = (await db.query(`select username from public.profiles where id = $1`, [id])).rows;
  return { id, username: p.username };
}

describe('every account has a unique username', () => {
  test('new accounts get one automatically, never a duplicate', async () => {
    const a = await signUp('Sam');
    const b = await signUp('Sam');
    const c = await signUp('Sam');
    assert.equal(a.username, 'sam');
    assert.notEqual(b.username, a.username);
    assert.notEqual(c.username, b.username);
    for (const x of [b, c]) assert.match(x.username, /^sam[0-9a-z]+$/);
  });

  test('short, empty or reserved names still get a valid username', async () => {
    for (const n of ['', 'Al', 'Admin', '***']) {
      const { username } = await signUp(n);
      assert.match(username, /^[a-z0-9_]{3,20}$/);
      assert.notEqual(username, 'admin');
    }
  });

  test('taken, reserved and empty usernames are refused; case is ignored', async () => {
    const a = await signUp('Lena');
    const b = await signUp('Omar');
    assert.match(await fails(db, b.id, `update public.profiles set username = $1 where id = $2`, [a.username, b.id]), /duplicate|unique/);
    assert.match(await fails(db, b.id, `update public.profiles set username = 'support' where id = $1`, [b.id]), /reserved/);
    assert.match(await fails(db, b.id, `update public.profiles set username = null where id = $1`, [b.id]), /required|null/);
    assert.match(await fails(db, b.id, `update public.profiles set username = 'LENA' where id = $1`, [b.id]), /duplicate|unique/);
    await as(db, b.id, `update public.profiles set username = 'Omar_K' where id = $1`, [b.id]);
    assert.equal((await db.query(`select username from public.profiles where id = $1`, [b.id])).rows[0].username, 'omar_k');
  });

  test('availability check, including private accounts', async () => {
    const a = await signUp('Priya');
    const b = await signUp('Theo');
    await db.query(`update public.profiles set private_profile = true where id = $1`, [a.id]);
    const check = async (u) => (await as(db, b.id, `select public.username_available($1) as r`, [u]))[0].r;
    assert.equal(await check(a.username), 'taken');
    assert.equal(await check(a.username.toUpperCase()), 'taken');
    assert.equal(await check(b.username), 'yours');
    assert.equal(await check('admin'), 'reserved');
    assert.equal(await check('a!'), 'invalid');
    assert.equal(await check('brand_new_name'), 'available');
    assert.match(await fails(db, null, `select public.username_available('x')`), /not signed in|permission/);
  });
});

describe('choosing a username at sign-up (20261212000000_signup_username.sql)', () => {
  async function signUpWith(name, username) {
    const id = randomUUID();
    await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, $2)`, [id, JSON.stringify({ name, username })]);
    return (await db.query(`select username from public.profiles where id = $1`, [id])).rows[0].username;
  }

  test('the chosen username is used exactly, lower-cased', async () => {
    assert.equal(await signUpWith('Momo', 'Night_Owl7'), 'night_owl7');
  });

  test('a taken, reserved or invalid choice still creates the account with a unique username', async () => {
    const first = await signUpWith('Kai', 'kai_runs');
    const second = await signUpWith('Kai', 'kai_runs');
    assert.equal(first, 'kai_runs');
    assert.notEqual(second, first);
    assert.match(second, /^kai_runs[0-9a-z]+$/);
    const reserved = await signUpWith('Max', 'admin');
    assert.notEqual(reserved, 'admin');
    assert.match(reserved, /^[a-z0-9_]{3,20}$/);
    assert.match(await signUpWith('Zoë', 'no spaces!'), /^[a-z0-9_]{3,20}$/);
    const none = (await db.query(`select count(*)::int as n from (select lower(username) from public.profiles group by 1 having count(*) > 1) d`)).rows[0].n;
    assert.equal(none, 0, 'no duplicates, ignoring case');
  });

  test('signed-out visitors can check if a username is free, without learning who has it', async () => {
    await signUpWith('Ivy', 'ivy_reads');
    const free = async (u) => (await as(db, null, `select public.username_free($1) as r`, [u]))[0].r;
    assert.equal(await free('ivy_reads'), 'taken');
    assert.equal(await free('IVY_READS'), 'taken');
    assert.equal(await free('support'), 'reserved');
    assert.equal(await free('a!'), 'invalid');
    assert.equal(await free('totally_new_name'), 'available');
  });
});

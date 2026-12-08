// Social picture choice, public look and ASCEND Points (supabase/migrations/20261211000000_identity_points.sql).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { as, fails, freshDb, user } from './harness.mjs';

let db;
before(async () => { db = await freshDb(); });

let ref = 0;
/** Give a user verified XP the way the server records it (several rows, each within the 300 limit). */
async function giveXp(uid, total) {
  for (let left = total; left > 0; left -= 300) {
    await db.query(`insert into public.xp_events (user_id, amount, label, source, ref) values ($1, $2, 'test', 'habit', $3)`, [uid, Math.min(300, left), `t:${++ref}`]);
  }
}
const status = async (uid) => (await as(db, uid, `select * from public.points_status()`))[0];

describe('ASCEND Points', () => {
  test('points come only from verified progress: XP/10 + 20 per level + 40 per challenge badge', async () => {
    const a = await user(db, 'Pointy');
    assert.deepEqual({ ...(await status(a)) }, { earned: 0, spent: 0, balance: 0, xp_points: 0, level_points: 0, badge_points: 0, premium: false });
    await giveXp(a, 1000); // level 5 exactly (50·5·4 = 1000)
    const s = await status(a);
    assert.equal(s.xp_points, 100);
    assert.equal(s.level_points, 80);
    assert.equal(s.balance, 180);
    // Private recovery XP never earns points.
    await db.query(`insert into public.private_xp_events (user_id, amount, label, source, ref) values ($1, 150, 'quit', 'quit', 'quit:abc:1')`, [a]);
    assert.equal((await status(a)).balance, 180);
  });

  test('level formula matches the app at every boundary', async () => {
    for (const [xp, lv] of [[0, 1], [99, 1], [100, 2], [299, 2], [300, 3], [999, 4], [1000, 5], [4499, 9], [4500, 10], [1_000_000, 141]]) {
      assert.equal((await db.query(`select public.level_from_xp($1) as l`, [xp])).rows[0].l, lv, `xp ${xp}`);
    }
  });

  test('buying: price from the server, no duplicates, no negative balance, no premium or progress items', async () => {
    const a = await user(db, 'Buyer');
    await giveXp(a, 1000); // 180 points
    assert.match(await fails(db, a, `select public.shop_buy('frame-jade')`), /Not enough points yet: 120 more/);
    assert.equal(Number((await as(db, a, `select public.shop_buy('frame-cobalt') as b`))[0].b), 30);
    assert.match(await fails(db, a, `select public.shop_buy('frame-cobalt')`), /already own/);
    assert.match(await fails(db, a, `select public.shop_buy('t-wayfinder')`), /Not enough points/); // 30 < 150
    assert.match(await fails(db, a, `select public.shop_buy('fx-moonlit')`), /Premium item/);
    assert.match(await fails(db, a, `select public.shop_buy('frame-white')`), /earned through progress/);
    assert.match(await fails(db, a, `select public.shop_buy('nope')`), /isn.t available/);
    const s = await status(a);
    assert.equal(s.spent, 150);
    assert.equal(s.balance, 30);
    // Purchases and balances can't be written directly.
    assert.match(await fails(db, a, `insert into public.cosmetic_purchases (user_id, item_id, price) values ($1, 't-ascendant', 1)`, [a]), /permission/);
    assert.match(await fails(db, a, `update public.shop_items set price = 1 where id = 't-ascendant'`), /permission/);
    assert.match(await fails(db, a, `select * from private.points_earned($1)`, [a]), /permission/);
  });

  test('purchases are private to their owner', async () => {
    const a = await user(db, 'Owner');
    const b = await user(db, 'Looker');
    await giveXp(a, 2000);
    await as(db, a, `select public.shop_buy('frame-cobalt')`);
    assert.equal((await as(db, a, `select item_id from public.cosmetic_purchases`)).length, 1);
    assert.equal((await as(db, b, `select item_id from public.cosmetic_purchases`)).length, 0);
  });

  test('losing XP later (undo) never makes the balance negative and never removes bought items', async () => {
    const a = await user(db, 'Undoer');
    await giveXp(a, 1000);
    await as(db, a, `select public.shop_buy('frame-cobalt')`);
    await db.query(`delete from public.xp_events where user_id = $1`, [a]);
    const s = await status(a);
    assert.equal(s.balance, 0);
    assert.equal(s.spent, 150);
    assert.equal((await as(db, a, `select item_id from public.cosmetic_purchases`)).length, 1);
    assert.match(await fails(db, a, `select public.shop_buy('t-wayfinder')`), /Not enough/);
  });
});

describe('public look and social picture', () => {
  test('set_look accepts owned, starter and progress items only', async () => {
    const a = await user(db, 'Looks');
    await giveXp(a, 1000);
    assert.match(await fails(db, a, `select public.set_look('{"frame":"frame-cobalt"}')`), /don.t own Cobalt/);
    await as(db, a, `select public.shop_buy('frame-cobalt')`);
    const saved = (await as(db, a, `select public.set_look('{"frame":"frame-cobalt","title":"t-riser","character":"char-kael"}') as l`))[0].l;
    assert.deepEqual(saved, { frame: 'frame-cobalt', title: 't-riser', character: 'char-kael' });
    assert.match(await fails(db, a, `select public.set_look('{"frame":"t-riser"}')`), /unknown item/); // wrong slot
    assert.match(await fails(db, a, `select public.set_look('{"hat":"frame-cobalt"}')`), /bad slot/);
    assert.match(await fails(db, a, `select public.set_look('{"effect":"fx-moonlit"}')`), /Premium item/);
    assert.match(await fails(db, a, `update public.profiles set look = '{"frame":"frame-rose"}' where id = $1`, [a]), /permission/);
  });

  test('premium items show while Premium is active and drop from others’ view when it ends', async () => {
    const a = await user(db, 'Prem');
    const b = await user(db, 'Viewer');
    await db.query(`insert into public.entitlements (user_id, premium, status, expires_at) values ($1, true, 'active', now() + interval '30 days')`, [a]);
    await as(db, a, `select public.set_look('{"effect":"fx-moonlit","title":"t-initiate"}')`);
    const seen = async () => (await as(db, b, `select look from public.avatar_info(array[$1::uuid])`, [a]))[0].look;
    assert.deepEqual(await seen(), { effect: 'fx-moonlit', title: 't-initiate' });
    await db.query(`update public.entitlements set expires_at = now() - interval '1 day' where user_id = $1`, [a]);
    assert.deepEqual(await seen(), { title: 't-initiate' });
  });

  test('picture choice: own account only, photo kept when switching, private profiles hide the photo', async () => {
    const a = await user(db, 'Pic');
    const b = await user(db, 'Other');
    const path = `${a}/${'0'.repeat(8)}-0000-0000-0000-${'0'.repeat(12)}.jpg`;
    await as(db, a, `select public.set_avatar($1)`, [path]);
    let r = (await as(db, b, `select * from public.avatar_info(array[$1::uuid])`, [a]))[0];
    assert.equal(r.avatar_mode, 'character'); // new accounts default to their character
    assert.equal(r.avatar_path, path);
    await as(db, a, `select public.set_avatar_mode('photo')`);
    await as(db, a, `select public.set_avatar_mode('character')`);
    r = (await as(db, b, `select * from public.avatar_info(array[$1::uuid])`, [a]))[0];
    assert.equal(r.avatar_path, path, 'switching to the character keeps the uploaded photo');
    assert.match(await fails(db, a, `select public.set_avatar_mode('robot')`), /bad mode/);
    assert.match(await fails(db, b, `update public.profiles set avatar_mode = 'photo' where id = $1`, [a]), /permission/);
    assert.match(await fails(db, b, `select public.set_avatar($1)`, [path]), /bad image path/); // can't set someone else's file
    await db.query(`update public.profiles set private_profile = true where id = $1`, [a]);
    r = (await as(db, b, `select * from public.avatar_info(array[$1::uuid])`, [a]))[0];
    assert.equal(r.avatar_path, null);
    assert.deepEqual(r.look, {});
    assert.match(await fails(db, null, `select * from public.avatar_info(array[$1::uuid])`, [a]), /permission/);
  });
});

describe('catalog', () => {
  test('server shop matches the app’s cosmetics (ids, kinds, unlock type, prices)', async () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'data', 'cosmetics.ts'), 'utf8');
    const app = [...src.matchAll(/\{ id: '([^']+)', kind: '([^']+)', name: '[^']*', unlock: \{ by: '([^']+)'(?:, (?:price|level|index|id|count): ([^ }]+))? \}/g)]
      .map(([, id, kind, by, p]) => ({ id, kind, unlock: by === 'start' ? 'starter' : by === 'points' || by === 'premium' ? by : 'progress', price: by === 'points' ? Number(p) : 0 }));
    const server = (await db.query(`select id, kind, unlock, price from public.shop_items order by id`)).rows;
    assert.ok(app.length >= 40, `parsed ${app.length} app items`);
    assert.deepEqual(app.sort((a, b) => a.id.localeCompare(b.id)), server);
  });
});

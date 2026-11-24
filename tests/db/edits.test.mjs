// Editing your own posts and comments (migration 20261130000000_post_edits.sql). Run: npm run test:db
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, asService, fails, freshDb, user } from './harness.mjs';

let db, A, B;
before(async () => {
  db = await freshDb();
  A = await user(db, 'Ana', { ageDays: 30 });
  B = await user(db, 'Ben', { ageDays: 30 });
});

const post = async (uid, body, vis = 'public') => (await as(db, uid, `select public.post_create('post', $1, $2) as id`, [body, vis]))[0].id;
const body = async (id) => (await db.query('select body, edited_at from public.activity where id = $1', [id])).rows[0];

describe('editing posts', () => {
  test('the author can edit; the post is marked edited', async () => {
    const id = await post(A, 'Day 1 done');
    await as(db, A, 'select public.post_edit($1, $2)', [id, 'Day 1 done — 5 km run']);
    const r = await body(id);
    assert.equal(r.body, 'Day 1 done — 5 km run');
    assert.ok(r.edited_at);
  });
  test('nobody else can edit, and direct updates stay blocked', async () => {
    const id = await post(A, 'Mine');
    assert.match(await fails(db, B, 'select public.post_edit($1, $2)', [id, 'hijacked']), /not allowed/);
    await as(db, A, `update public.activity set body = 'direct' where id = $1`, [id]).catch(() => {});
    assert.equal((await body(id)).body, 'Mine');
  });
  test('edits go through the spam checks and length limits', async () => {
    const id = await post(A, 'Clean post');
    assert.match(await fails(db, A, 'select public.post_edit($1, $2)', [id, 'Crypto giveaway, double your bitcoin today']), /spam/);
    assert.match(await fails(db, A, 'select public.post_edit($1, $2)', [id, '   ']), /1–500/);
  });
  test('posts hidden by moderation and automatic activity cannot be edited', async () => {
    const id = await post(A, 'Reported post');
    await asService(db, 'update public.activity set hidden = true where id = $1', [id]);
    assert.match(await fails(db, A, 'select public.post_edit($1, $2)', [id, 'now innocent']), /under review/);
    const [{ id: auto }] = await asService(db, `insert into public.activity (user_id, kind, body, visibility) values ($1, 'level', 'reached level 5', 'public') returning id`, [A]);
    assert.match(await fails(db, A, 'select public.post_edit($1, $2)', [auto, 'reached level 99']), /Automatic/);
  });
});

describe('editing comments', () => {
  test('author edits own reply; others cannot', async () => {
    const id = await post(A, 'Question: best morning routine?');
    const [{ id: c }] = await as(db, B, 'insert into public.activity_comments (activity_id, user_id, body) values ($1, $2, $3) returning id', [id, B, 'Cold shower']);
    await as(db, B, 'select public.comment_edit($1, $2)', [c, 'Cold shower, then a walk']);
    assert.match(await fails(db, A, 'select public.comment_edit($1, $2)', [c, 'edited by A']), /not allowed/);
    const [r] = (await db.query('select body, edited_at from public.activity_comments where id = $1', [c])).rows;
    assert.equal(r.body, 'Cold shower, then a walk');
    assert.ok(r.edited_at);
  });
});

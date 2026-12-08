// Community redesign: saved posts, comment previews, profile posts/stats, group intros/wins/
// announcements and mention privacy (migration 20261214000000_social_home.sql). Run: npm run test:db
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, asService, fails, freshDb, user } from './harness.mjs';

let db, A, B, C;
before(async () => {
  db = await freshDb();
  A = await user(db, 'Ana', { ageDays: 30, username: 'ana_up' });
  B = await user(db, 'Ben', { ageDays: 30, username: 'ben_up' });
  C = await user(db, 'Cal', { ageDays: 30, username: 'cal_up' });
});

const post = async (uid, body, vis = 'public') => (await as(db, uid, `select public.post_create('post', $1, $2) as id`, [body, vis]))[0].id;
const befriend = async (x, y) => { await as(db, x, 'select public.friend_request($1)', [y]); await as(db, y, 'select public.friend_respond($1, true)', [x]); };

describe('saved posts', () => {
  test('save, list, unsave — private to the saver', async () => {
    const id = await post(A, 'Morning run, 5 km');
    assert.equal((await as(db, B, 'select public.post_save($1, true) as s', [id]))[0].s, true);
    const saved = await as(db, B, 'select id from public.saved_posts()');
    assert.deepEqual(saved.map((r) => Number(r.id)), [Number(id)]);
    assert.equal((await as(db, C, 'select count(*)::int as n from public.activity_saves'))[0].n, 0, 'others cannot see my saves');
    assert.equal((await as(db, B, 'select saved from public.feed_extras($1)', [[id]]))[0].saved, true);
    await as(db, B, 'select public.post_save($1, false)', [id]);
    assert.equal((await as(db, B, 'select count(*)::int as n from public.saved_posts()'))[0].n, 0);
  });
  test('cannot save a post you cannot see, or insert saves directly', async () => {
    const id = await post(A, 'Only for me', 'private');
    assert.match(await fails(db, B, 'select public.post_save($1, true)', [id]), /not allowed/);
    assert.ok(await fails(db, B, 'insert into public.activity_saves (user_id, activity_id) values ($1, $2)', [B, id]));
  });
});

describe('progress context on posts', () => {
  test('a short, clean label is kept; long or spammy ones are refused', async () => {
    const ctx = (label, type = 'level') => JSON.stringify({ context: { type, label } });
    const [{ id }] = await as(db, A, `select public.post_create('progress', 'Hit level 12', 'public', '{}', null, $1::jsonb) as id`, [ctx('Level 12 · Adept')]);
    assert.equal((await db.query('select data from public.activity where id = $1', [id])).rows[0].data.context.label, 'Level 12 · Adept');
    assert.match(await fails(db, A, `select public.post_create('progress', 'x', 'public', '{}', null, $1::jsonb)`, [ctx('L'.repeat(81))]), /can’t be shared/);
    assert.match(await fails(db, A, `select public.post_create('progress', 'x', 'public', '{}', null, $1::jsonb)`, [ctx('quit counter', 'quit')]), /can’t be shared/);
    assert.match(await fails(db, A, `select public.post_create('progress', 'x', 'public', '{}', null, $1::jsonb)`, [ctx('Crypto giveaway, double your bitcoin today')]), /spam/);
  });
});

describe('feed extras and profiles', () => {
  test('comment previews: newest two top-level comments, blocked people left out', async () => {
    const id = await post(A, 'Question: best book on habits?');
    for (const [u, t] of [[B, 'Atomic Habits'], [C, 'The Power of Habit'], [B, 'Also Tiny Habits']]) {
      await as(db, u, 'insert into public.activity_comments (activity_id, user_id, body) values ($1, $2, $3)', [id, u, t]);
    }
    let [r] = await as(db, A, 'select previews from public.feed_extras($1)', [[id]]);
    assert.deepEqual(r.previews.map((p) => p.body), ['The Power of Habit', 'Also Tiny Habits']);
    await as(db, A, 'select public.block_player($1)', [B]);
    [r] = await as(db, A, 'select previews from public.feed_extras($1)', [[id]]);
    assert.ok(r.previews.every((p) => p.user_id !== B));
    await as(db, A, 'select public.unblock_player($1)', [B]);
  });
  test('user_posts shows only what the viewer may see', async () => {
    const pub = await post(C, 'Public win');
    const fr = await post(C, 'Friends only update', 'friends');
    const mine = await post(C, 'Private note', 'private');
    const ids = async (viewer) => (await as(db, viewer, 'select id from public.user_posts($1)', [C])).map((r) => Number(r.id));
    assert.deepEqual((await ids(B)).sort(), [Number(pub)]);
    await befriend(B, C);
    assert.deepEqual((await ids(B)).sort((a, b) => a - b), [Number(pub), Number(fr)].sort((a, b) => a - b));
    assert.ok((await ids(C)).includes(Number(mine)), 'the author sees their private posts');
  });
  test('profile stats; hidden for private profiles unless friends', async () => {
    await as(db, A, 'insert into public.follows (follower, followee) values ($1, $2)', [A, C]);
    const [s] = await as(db, B, 'select * from public.profile_stats($1)', [C]);
    assert.equal(s.followers, 1);
    assert.equal(s.friends, 1);
    await asService(db, 'update public.profiles set private_profile = true where id = $1', [C]);
    assert.equal((await as(db, A, 'select * from public.profile_stats($1)', [C])).length, 0, 'stranger sees nothing');
    assert.equal((await as(db, B, 'select * from public.profile_stats($1)', [C])).length, 1, 'friend still sees them');
    await asService(db, 'update public.profiles set private_profile = false where id = $1', [C]);
  });
});

describe('groups: intros, wins, announcements', () => {
  const say = (uid, body, kind = 'text', data = {}) => as(db, uid,
    `insert into public.community_messages (community_id, channel, user_id, body, kind, data) values ('beginners', 'general-chat', $1, $2, $3, $4) returning id`, [uid, body, kind, JSON.stringify(data)]);
  test('members introduce themselves once a day and share wins', async () => {
    await as(db, A, `insert into public.server_members (server_id, user_id) values ('beginners', $1)`, [A]);
    await say(A, 'Hi, I am Ana — working on mornings.', 'intro');
    assert.match(await fails(db, A, `insert into public.community_messages (community_id, channel, user_id, body, kind) values ('beginners', 'general-chat', $1, 'Hello again', 'intro')`, [A]), /already introduced/);
    await say(A, 'Hit a 7-day streak', 'win', { label: '7-day streak' });
    const [o] = await as(db, B, `select * from public.room_overview('beginners')`);
    assert.equal(o.members, 1);
    assert.equal(o.newcomers[0].name, 'Ana');
    assert.equal(o.can_announce, false);
  });
  test('only moderators announce in official groups; kind cannot be changed by editing', async () => {
    assert.match(await fails(db, B, `insert into public.community_messages (community_id, channel, user_id, body, kind) values ('beginners', 'general-chat', $1, 'Big news', 'announcement')`, [B]), /admins/);
    await asService(db, `update public.profiles set role = 'moderator' where id = $1`, [C]);
    const [{ id }] = await say(C, 'Welcome week starts Monday!', 'announcement');
    const [o] = await as(db, B, `select announcement from public.room_overview('beginners')`);
    assert.equal(o.announcement.body, 'Welcome week starts Monday!');
    await asService(db, `update public.community_messages set kind = 'text' where id = $1`, [id]);
    assert.equal((await db.query('select kind from public.community_messages where id = $1', [id])).rows[0].kind, 'announcement');
  });
});

describe('mention privacy', () => {
  const mentions = async (uid) => (await db.query(`select count(*)::int as n from public.notifications where user_id = $1 and kind = 'mention'`, [uid])).rows[0].n;
  test('nobody / friends / everyone', async () => {
    const before0 = await mentions(B);
    await asService(db, `update public.profiles set mention_policy = 'nobody' where id = $1`, [B]);
    await as(db, A, `insert into public.community_messages (community_id, channel, user_id, body) values ('beginners', 'general-chat', $1, 'hey @ben_up how is it going')`, [A]);
    assert.equal(await mentions(B), before0, 'nobody: no notification');
    await asService(db, `update public.profiles set mention_policy = 'friends' where id = $1`, [B]);
    await as(db, A, `insert into public.community_messages (community_id, channel, user_id, body) values ('beginners', 'general-chat', $1, '@ben_up are you joining the challenge')`, [A]);
    assert.equal(await mentions(B), before0, 'friends: strangers do not notify');
    await as(db, C, `insert into public.community_messages (community_id, channel, user_id, body) values ('beginners', 'general-chat', $1, '@ben_up nice work today friend')`, [C]);
    assert.equal(await mentions(B), before0 + 1, 'friends: a friend does');
  });
});

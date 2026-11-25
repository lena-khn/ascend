// Multi-user tests for the community backend: privacy, RLS, E2EE storage rules, groups, receipts,
// notifications, moderation, rate limits, challenges and rankings. Run: npm run test:db
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, b64key, fails, fakeEnvelope, freshDb, user } from './harness.mjs';

let db, A, B, C, D, M;
const friends = async (x, y) => { await as(db, x, 'select public.friend_request($1)', [y]); await as(db, y, 'select public.friend_respond($1, true)', [x]); };

before(async () => {
  db = await freshDb();
  A = await user(db, 'Ana'); B = await user(db, 'Ben'); C = await user(db, 'Cleo'); D = await user(db, 'Dev', { ageDays: 0 });
  M = await user(db, 'Mod');
  await db.query(`update public.profiles set role = 'moderator' where id = $1`, [M]);
});

describe('accounts and profile privacy', () => {
  test('anonymous users cannot read profiles or call social functions', async () => {
    assert.match(await fails(db, null, 'select id from public.profiles'), /permission denied/);
    assert.match(await fails(db, null, 'select * from public.direct_messages'), /permission denied|row-level/);
    assert.match(await fails(db, null, 'select * from public.dm_inbox()'), /permission denied/);
  });
  test('others cannot read last_active, notification prefs or privacy switches directly', async () => {
    assert.match(await fails(db, B, 'select last_active from public.profiles where id = $1', [A]), /permission denied/);
    assert.match(await fails(db, B, 'select notify_prefs from public.profiles where id = $1', [A]), /permission denied/);
    const rows = await as(db, B, 'select name from public.profiles where id = $1', [A]);
    assert.equal(rows[0].name, 'Ana');
  });
  test('nobody can make themselves a moderator', async () => {
    assert.match(await fails(db, A, `update public.profiles set role = 'admin' where id = $1`, [A]), /permission denied/);
  });
  test('background profile sync (update of name, privacy, crest) works; changing id is impossible', async () => {
    await as(db, A, `update public.profiles set name = 'Ana', private_profile = false, crest = '{"level": 3}' where id = $1`, [A]);
    assert.equal((await as(db, B, 'select crest from public.profiles where id = $1', [A]))[0].crest.level, 3);
    assert.match(await fails(db, A, `update public.profiles set id = $2 where id = $1`, [A, B]), /permission denied/);
    // PostgREST-style upsert also SETs id, which column privileges refuse — the app must not use it.
    assert.match(await fails(db, A, `insert into public.profiles (id, name) values ($1, 'x') on conflict (id) do update set id = excluded.id, name = excluded.name`, [A]), /permission denied/);
  });
  test('hand-written upsert without id still works', async () => {
    await as(db, A, `insert into public.profiles (id, name, private_profile, crest) values ($1, 'Ana', false, '{"level": 4}') on conflict (id) do update set name = excluded.name, private_profile = excluded.private_profile, crest = excluded.crest`, [A]);
    assert.equal((await as(db, B, 'select crest from public.profiles where id = $1', [A]))[0].crest.level, 4);
    assert.match(await fails(db, B, `insert into public.profiles (id, name) values ($1, 'x') on conflict (id) do update set name = excluded.name`, [A]), /row-level security/);
  });
  test('my_profile returns own settings only', async () => {
    const r = await as(db, A, 'select * from public.my_profile()');
    assert.equal(r.length, 1); assert.equal(r[0].id, A); assert.equal(r[0].show_online, true);
  });
  test('online status respects the show_online switch', async () => {
    await friends(A, B);
    await as(db, A, 'select public.heartbeat()');
    let f = await as(db, B, 'select * from public.my_friends()');
    assert.ok(f.find((x) => x.id === A).last_active, 'friend sees online time');
    assert.equal((await as(db, B, 'select * from public.online_friends()')).length, 1);
    await as(db, A, 'update public.profiles set show_online = false where id = $1', [A]);
    f = await as(db, B, 'select * from public.my_friends()');
    assert.equal(f.find((x) => x.id === A).last_active, null, 'hidden when switched off');
    assert.equal((await as(db, B, 'select * from public.online_friends()')).length, 0);
    await as(db, A, 'update public.profiles set show_online = true where id = $1', [A]);
  });
});

describe('friends, blocking, notifications', () => {
  test('friend request and accept notify the other person', async () => {
    await as(db, A, 'select public.friend_request($1)', [C]);
    const n = await as(db, C, `select * from public.my_notifications()`);
    assert.ok(n.some((x) => x.kind === 'friend_request' && x.actor_id === A));
    await as(db, C, 'select public.friend_respond($1, true)', [A]);
    assert.ok((await as(db, A, 'select * from public.my_notifications()')).some((x) => x.kind === 'friend_accept'));
  });
  test('notifications are private to their owner and cannot be forged', async () => {
    assert.equal((await as(db, B, `select * from public.notifications where user_id = $1`, [C])).length, 0);
    assert.match(await fails(db, B, `insert into public.notifications (user_id, kind) values ($1, 'mention')`, [C]), /permission denied/);
    assert.match(await fails(db, B, `select public.notify($1, 'mention', $2, '{}')`, [C, B]), /permission denied/);
  });
  test('notification preferences switch kinds off', async () => {
    await as(db, D, `update public.profiles set notify_prefs = '{"friend_request": false}' where id = $1`, [D]);
    await as(db, B, 'select public.friend_request($1)', [D]);
    assert.equal((await as(db, D, `select * from public.my_notifications()`)).filter((x) => x.kind === 'friend_request').length, 0);
  });
  test('blocking ends the friendship, hides the player and stops requests', async () => {
    const E = await user(db, 'Eve');
    await friends(A, E);
    await as(db, A, 'select public.block_player($1)', [E]);
    assert.equal((await as(db, A, 'select * from public.my_friends()')).some((x) => x.id === E), false);
    assert.equal((await as(db, E, 'select * from public.player_card($1)', [A])).length, 0);
    assert.match(await fails(db, E, 'select public.friend_request($1)', [A]), /not allowed/);
    assert.match(await fails(db, E, 'select public.dm_start($1)', [A]), /not allowed/);
    await as(db, A, 'select public.unblock_player($1)', [E]);
    assert.equal((await as(db, E, 'select * from public.player_card($1)', [A])).length, 1);
  });
});

describe('encrypted direct messages', () => {
  let conv;
  test('device keys: register, readable public keys, no hijacking', async () => {
    const dev = crypto.randomUUID();
    await as(db, A, 'select public.register_device($1, $2, $3)', [dev, b64key(1), b64key(2)]);
    assert.equal((await as(db, B, 'select * from public.device_keys where user_id = $1', [A])).length, 1);
    assert.match(await fails(db, B, 'select public.register_device($1, $2, $3)', [dev, b64key(3), b64key(4)]), /already used/);
    assert.match(await fails(db, A, 'select public.register_device($1, $2, $3)', [crypto.randomUUID(), 'not-base64', b64key(4)]), /check constraint/);
    assert.match(await fails(db, A, `insert into public.device_keys (device_id, user_id, dh_pub, sign_pub) values ($1, $2, $3, $3)`, [crypto.randomUUID(), A, b64key(5)]), /permission denied/);
  });
  test('only 5 devices stay active; the oldest is signed out', async () => {
    for (let i = 0; i < 6; i++) await as(db, B, 'select public.register_device($1, $2, $3)', [crypto.randomUUID(), b64key(10 + i), b64key(20 + i)]);
    const d = await as(db, B, 'select * from public.my_devices()');
    assert.equal(d.filter((x) => !x.revoked_at).length, 5);
  });
  test('plaintext messages are rejected; ciphertext envelopes are accepted', async () => {
    conv = (await as(db, A, 'select public.dm_start($1) as c', [B]))[0].c;
    assert.match(await fails(db, A, `insert into public.direct_messages (conversation_id, sender_id, body) values ($1, $2, 'hello')`, [conv, A]), /permission denied|row-level security/);
    assert.match(await fails(db, A, `insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, '{"v":1}')`, [conv, A]), /bad envelope/);
    await as(db, A, `insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)`, [conv, A, fakeEnvelope()]);
    const rows = await as(db, B, 'select body, enc from public.direct_messages where conversation_id = $1', [conv]);
    assert.equal(rows.length, 1); assert.equal(rows[0].body, null); assert.equal(rows[0].enc.c, 'ciphertext');
  });
  test('people outside the conversation see nothing', async () => {
    assert.equal((await as(db, C, 'select * from public.direct_messages where conversation_id = $1', [conv])).length, 0);
    assert.equal((await as(db, C, 'select * from public.conversation_devices($1)', [conv])).length, 0);
    assert.equal((await as(db, C, 'select * from public.conversations where id = $1', [conv])).length, 0);
    assert.match(await fails(db, C, `insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)`, [conv, C, fakeEnvelope()]), /row-level security/);
    assert.equal((await as(db, C, 'select * from public.dm_receipts($1)', [conv])).length, 0);
  });
  test('conversation_devices lists every member device for encryption', async () => {
    const d = await as(db, A, 'select * from public.conversation_devices($1)', [conv]);
    assert.equal(new Set(d.map((x) => x.user_id)).size, 2);
  });
  test('read receipts respect both people’s settings; read positions are not directly readable', async () => {
    await as(db, B, 'select public.dm_mark($1, true)', [conv]);
    let r = await as(db, A, 'select * from public.dm_receipts($1)', [conv]);
    assert.ok(r[0].last_read && r[0].last_delivered);
    await as(db, B, 'update public.profiles set read_receipts = false where id = $1', [B]);
    r = await as(db, A, 'select * from public.dm_receipts($1)', [conv]);
    assert.equal(r[0].last_read, null); assert.ok(r[0].last_delivered);
    await as(db, B, 'update public.profiles set read_receipts = true where id = $1', [B]);
    assert.match(await fails(db, A, 'select last_read from public.conversation_members where conversation_id = $1', [conv]), /permission denied/);
  });
  test('edit and delete only your own messages; deletion erases the ciphertext', async () => {
    const [{ id }] = await as(db, A, 'select id from public.direct_messages where conversation_id = $1', [conv]);
    assert.match(await fails(db, B, 'select public.dm_edit($1, $2)', [id, fakeEnvelope()]), /edit your own/);
    await as(db, A, 'select public.dm_edit($1, $2)', [id, fakeEnvelope({ c: 'edited' })]);
    assert.equal((await as(db, B, 'select enc from public.direct_messages where id = $1', [id]))[0].enc.c, 'edited');
    await as(db, A, 'select public.dm_delete($1)', [id]);
    const [row] = await as(db, B, 'select enc, body, deleted_at from public.direct_messages where id = $1', [id]);
    assert.equal(row.enc, null); assert.equal(row.body, null); assert.ok(row.deleted_at);
  });
  test('unread counts in the inbox', async () => {
    await as(db, A, `insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)`, [conv, A, fakeEnvelope()]);
    const inbox = await as(db, B, 'select * from public.dm_inbox()');
    assert.equal(inbox.find((x) => x.conversation_id === conv).unread, 1);
  });
  test('strangers land in message requests and respect dm_policy', async () => {
    await as(db, C, `update public.profiles set dm_policy = 'friends' where id = $1`, [C]);
    const F = await user(db, 'Finn');
    assert.match(await fails(db, F, 'select public.dm_start($1)', [C]), /only accepts messages from friends/);
    await as(db, C, `update public.profiles set dm_policy = 'everyone' where id = $1`, [C]);
    const c2 = (await as(db, F, 'select public.dm_start($1) as c', [C]))[0].c;
    assert.equal((await as(db, C, 'select * from public.dm_inbox()')).find((x) => x.conversation_id === c2).status, 'request');
    assert.match(await fails(db, C, `insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)`, [c2, C, fakeEnvelope()]), /row-level security/);
    await as(db, C, 'select public.dm_accept($1)', [c2]);
    await as(db, C, `insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)`, [c2, C, fakeEnvelope()]);
  });
});

describe('group chats', () => {
  let g, early;
  test('owner creates a group with friends only', async () => {
    const stranger = await user(db, 'Gus');
    g = (await as(db, A, 'select public.dm_group($1, $2) as c', ['Squad', [B, stranger]]))[0].c;
    const people = await as(db, A, 'select * from public.conversation_people($1)', [g]);
    assert.deepEqual(people.map((p) => p.role).sort(), ['member', 'owner']);
    assert.ok((await as(db, B, 'select * from public.my_notifications()')).some((x) => x.kind === 'group_added'));
  });
  test('new members cannot read messages from before they joined', async () => {
    await as(db, A, `insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)`, [g, A, fakeEnvelope({ c: 'before C' })]);
    early = (await as(db, A, `select max(id) as id from public.direct_messages where conversation_id = $1`, [g]))[0].id;
    await new Promise((r) => setTimeout(r, 5));
    await as(db, A, 'select public.group_add($1, $2)', [g, C]);
    await as(db, A, `insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)`, [g, A, fakeEnvelope({ c: 'after C' })]);
    const seen = (await as(db, C, 'select enc from public.direct_messages where conversation_id = $1 and kind = $2', [g, 'text'])).map((r) => r.enc.c);
    assert.deepEqual(seen, ['after C']);
  });
  test('members cannot add or remove people; admins can', async () => {
    const H = await user(db, 'Hal'); await friends(B, H);
    assert.match(await fails(db, B, 'select public.group_add($1, $2)', [g, H]), /Only group admins/);
    await as(db, A, 'select public.group_set_role($1, $2, $3)', [g, B, 'admin']);
    await as(db, B, 'select public.group_add($1, $2)', [g, H]);
    assert.match(await fails(db, B, 'select public.group_remove($1, $2)', [g, A]), /not allowed/);
  });
  test('removed members lose access and stop receiving keys', async () => {
    await as(db, A, 'select public.group_remove($1, $2)', [g, C]);
    assert.equal((await as(db, C, 'select * from public.direct_messages where conversation_id = $1', [g])).length, 0);
    const devs = await as(db, A, 'select * from public.conversation_devices($1)', [g]);
    assert.equal(devs.some((d) => d.user_id === C), false);
    assert.equal((await as(db, C, 'select * from public.realtime_topic_allowed($1) as ok', [`dm:${g}`]))[0].ok, false);
  });
  test('pins are admin-only in groups', async () => {
    const H2 = (await as(db, A, `select user_id from public.conversation_people($1) where role = 'member' limit 1`, [g]))[0].user_id;
    assert.match(await fails(db, H2, 'select public.group_pin($1, $2, true)', [g, early]), /Only group admins/);
    await as(db, A, 'select public.group_pin($1, $2, true)', [g, early]);
    assert.deepEqual((await as(db, B, 'select pinned from public.conversation_info($1)', [g]))[0].pinned.map(Number), [Number(early)]);
  });
  test('owner leaving hands the group to an admin', async () => {
    await as(db, A, 'select public.group_leave($1)', [g]);
    assert.equal((await as(db, B, 'select my_role from public.conversation_info($1)', [g]))[0].my_role, 'owner');
  });
});

describe('realtime and storage authorization', () => {
  test('private topics are limited to members', async () => {
    const conv = (await as(db, A, 'select public.dm_start($1) as c', [B]))[0].c;
    assert.equal((await as(db, A, 'select public.realtime_topic_allowed($1) as ok', [`dm:${conv}`]))[0].ok, true);
    assert.equal((await as(db, C, 'select public.realtime_topic_allowed($1) as ok', [`dm:${conv}`]))[0].ok, false);
    assert.equal((await as(db, C, 'select public.realtime_topic_allowed($1) as ok', ['dm:not-a-uuid']))[0].ok, false);
    assert.equal((await as(db, C, 'select public.realtime_topic_allowed($1) as ok', ['room:global']))[0].ok, true);
    assert.equal((await as(db, C, 'select public.realtime_topic_allowed($1) as ok', ['room:advanced']))[0].ok, false, 'XP-gated room');
    assert.equal((await as(db, C, 'select public.realtime_topic_allowed($1) as ok', [`rows:${C}:inbox:abc`]))[0].ok, true, 'own live-updates topic');
    assert.equal((await as(db, C, 'select public.realtime_topic_allowed($1) as ok', [`rows:${A}:notes`]))[0].ok, false, 'someone else’s topic');
    assert.equal((await as(db, C, 'select public.realtime_topic_allowed($1) as ok', ['inbox-xyz']))[0].ok, false, 'unknown topics refused');
    await as(db, A, `insert into realtime.messages (topic, extension, payload) values ($1, 'broadcast', '{}')`, [`dm:${conv}`], { topic: `dm:${conv}` });
    let denied = false;
    try { await as(db, C, `insert into realtime.messages (topic, extension, payload) values ($1, 'broadcast', '{}')`, [`dm:${conv}`], { topic: `dm:${conv}` }); } catch (e) { denied = /row-level security/.test(e.message); }
    assert.ok(denied, 'non-member cannot broadcast (typing) into the chat topic');
    assert.equal((await as(db, C, `select * from realtime.messages`, [], { topic: `dm:${conv}` })).length, 0, 'non-member cannot listen');
    assert.equal((await as(db, B, `select * from realtime.messages`, [], { topic: `dm:${conv}` })).length, 1, 'member can listen');
  });
  test('chat files: only members upload into their own folder and read', async () => {
    const conv = (await as(db, A, 'select public.dm_start($1) as c', [B]))[0].c;
    await as(db, A, `insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [`${conv}/${A}/${crypto.randomUUID()}.bin`]);
    assert.match(await fails(db, C, `insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [`${conv}/${C}/x.bin`]), /row-level security/);
    assert.match(await fails(db, B, `insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [`${conv}/${A}/y.bin`]), /row-level security/);
    assert.equal((await as(db, B, `select * from storage.objects where bucket_id = 'dm-media' and name like $1`, [`${conv}/%`])).length, 1);
    assert.equal((await as(db, C, `select * from storage.objects where bucket_id = 'dm-media' and name like $1`, [`${conv}/%`])).length, 0);
  });
  test('post photos are readable only by people who can see the post', async () => {
    const path = `${A}/${crypto.randomUUID()}.jpg`;
    await as(db, A, `insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [path]);
    await as(db, A, `select public.post_create('progress', 'Week 3 done', 'friends', $1)`, [[path]]);
    const stranger = await user(db, 'Ivy');
    assert.equal((await as(db, B, `select * from storage.objects where name = $1`, [path])).length, 1, 'friend');
    assert.equal((await as(db, stranger, `select * from storage.objects where name = $1`, [path])).length, 0, 'stranger');
    assert.match(await fails(db, A, `select public.post_create('post', 'x', 'public', $1)`, [[`${B}/${crypto.randomUUID()}.jpg`]]), /bad media path/);
  });
});

describe('feed', () => {
  test('visibility: public, friends and only-me', async () => {
    const J = await user(db, 'Jo');
    await as(db, A, `select public.post_create('post', 'friends only', 'friends')`);
    await as(db, A, `select public.post_create('question', 'public question?', 'public')`);
    await as(db, A, `select public.post_create('post', 'just me', 'private')`);
    const fb = (await as(db, B, `select body from public.feed('friends')`)).map((r) => r.body);
    assert.ok(fb.includes('friends only') && fb.includes('public question?') && !fb.includes('just me'));
    const disc = (await as(db, J, `select body from public.feed('discover')`)).map((r) => r.body);
    assert.ok(disc.includes('public question?') && !disc.includes('friends only'));
    assert.ok((await as(db, A, `select body from public.feed('mine')`)).some((r) => r.body === 'just me'));
  });
  test('following filter and comments with replies notify', async () => {
    await as(db, D, `insert into public.follows (follower, followee) values ($1, $2)`, [D, A]);
    assert.ok((await as(db, D, `select body from public.feed('following')`)).some((r) => r.body === 'public question?'));
    const [{ id }] = await as(db, A, `select id from public.activity where body = 'public question?'`);
    await as(db, B, `insert into public.activity_comments (activity_id, user_id, body) values ($1, $2, 'Try 3x5')`, [id, B]);
    const [{ id: cid }] = await as(db, B, `select id from public.activity_comments where activity_id = $1`, [id]);
    await as(db, C, `insert into public.activity_comments (activity_id, user_id, body, parent_id) values ($1, $2, 'Agree', $3)`, [id, C, cid]);
    assert.ok((await as(db, B, 'select * from public.my_notifications()')).some((x) => x.kind === 'reply'));
    assert.ok((await as(db, A, 'select * from public.my_notifications()')).some((x) => x.kind === 'comment'));
    assert.equal((await as(db, B, 'select * from public.activity_comments_for($1)', [id])).length, 2);
  });
  test('posts are rate limited and links wait for new accounts', async () => {
    assert.match(await fails(db, D, `select public.post_create('post', 'see https://spam.example', 'public')`), /New accounts can post links/);
    const K = await user(db, 'Kai');
    for (let i = 0; i < 20; i++) await as(db, K, `select public.post_create('post', $1, 'friends')`, [`post ${i}`]);
    assert.match(await fails(db, K, `select public.post_create('post', 'one more', 'friends')`), /posted a lot today/);
  });
});

describe('servers and channels', () => {
  test('join, post, reply, react, mention', async () => {
    await as(db, A, `insert into public.server_members (server_id, user_id) values ('fitness', $1)`, [A]);
    await as(db, A, `insert into public.community_messages (community_id, channel, user_id, body) values ('fitness', 'general-chat', $1, 'hey @ben')`, [A]);
    assert.ok((await as(db, B, 'select * from public.my_notifications()')).some((x) => x.kind === 'mention'));
    const [{ id }] = await as(db, B, `select id from public.community_messages where body = 'hey @ben'`);
    await as(db, B, `insert into public.community_messages (community_id, channel, user_id, body, reply_to) values ('fitness', 'general-chat', $1, 'hi!', $2)`, [B, id]);
    await as(db, B, `insert into public.community_reactions (message_id, user_id, emoji) values ($1, $2, 'fire')`, [id, B]);
    assert.equal((await as(db, A, `select * from public.community_reactions where message_id = $1`, [id])).length, 1);
    assert.equal((await as(db, A, `select * from public.room_members('fitness')`)).length, 1);
  });
  test('edits are own-only and marked', async () => {
    const [{ id }] = await as(db, B, `select id from public.community_messages where body = 'hi!'`);
    await as(db, A, `update public.community_messages set body = 'hacked' where id = $1`, [id]);
    assert.equal((await as(db, A, `select body from public.community_messages where id = $1`, [id]))[0].body, 'hi!');
    await as(db, B, `update public.community_messages set body = 'hi there!' where id = $1`, [id]);
    assert.ok((await as(db, A, `select edited_at from public.community_messages where id = $1`, [id]))[0].edited_at);
  });
  test('rate limit, duplicates and XP-gated rooms', async () => {
    const L = await user(db, 'Lee');
    await as(db, L, `insert into public.community_messages (community_id, channel, user_id, body) values ('global', 'off-topic', $1, 'same')`, [L]);
    assert.match(await fails(db, L, `insert into public.community_messages (community_id, channel, user_id, body) values ('global', 'off-topic', $1, 'same')`, [L]), /just sent that/);
    for (let i = 0; i < 7; i++) await as(db, L, `insert into public.community_messages (community_id, channel, user_id, body) values ('global', 'off-topic', $1, $2)`, [L, `m${i}`]);
    assert.match(await fails(db, L, `insert into public.community_messages (community_id, channel, user_id, body) values ('global', 'off-topic', $1, 'too fast')`, [L]), /Slow down/);
    assert.match(await fails(db, L, `insert into public.community_messages (community_id, channel, user_id, body) values ('advanced', 'general-chat', $1, 'let me in')`, [C]), /row-level security/);
  });
});

describe('moderation', () => {
  let target, offender;
  test('three reports auto-hide public content pending review', async () => {
    offender = await user(db, 'Troll');
    await as(db, offender, `insert into public.community_messages (community_id, channel, user_id, body) values ('global', 'general-chat', $1, 'nasty')`, [offender]);
    [{ id: target }] = await as(db, A, `select id from public.community_messages where body = 'nasty'`);
    for (const r of [A, B, C]) await as(db, r, `select public.report_content('room_message', $1, null, 'harassment')`, [target]);
    assert.equal((await as(db, D, `select * from public.community_messages where id = $1`, [target])).length, 0);
  });
  test('reports for encrypted chats carry only what the reporter submits', async () => {
    const conv = (await as(db, offender, 'select public.dm_start($1) as c', [A]).catch(async () => { await as(db, A, `update public.profiles set dm_policy = 'everyone' where id = $1`, [A]); return as(db, offender, 'select public.dm_start($1) as c', [A]); }))[0].c;
    await as(db, offender, `insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)`, [conv, offender, fakeEnvelope()]).catch(() => {});
    const [{ id }] = await as(db, A, `select id from public.direct_messages where conversation_id = $1`, [conv]);
    await as(db, A, `select public.report_content('dm', $1, null, 'scam', 'send me your password')`, [id]);
    assert.match(await fails(db, C, `select public.report_content('dm', $1, null, 'x', null)`, [id]), /not found/);
  });
  test('only moderators see the queue; moderators never get DM ciphertext access', async () => {
    assert.match(await fails(db, A, `select * from public.mod_queue()`), /moderators only/);
    const q = await as(db, M, `select * from public.mod_queue()`);
    const dm = q.find((x) => x.kind === 'dm');
    assert.equal(dm.content, 'send me your password'); assert.equal(dm.public_body, null);
    assert.equal((await as(db, M, `select * from public.direct_messages where id = $1`, [dm.ref])).length, 0);
  });
  test('remove, restrict, appeal, lift', async () => {
    const [{ id: rep }] = await as(db, M, `select id from public.mod_queue() where kind = 'room_message' limit 1`);
    await as(db, M, `select public.mod_resolve($1, 'remove', 'Harassment')`, [rep]);
    const [{ r }] = await as(db, M, `select public.mod_restrict($1, 'mute', 24, 'Harassment in #general-chat') as r`, [offender]);
    assert.match(await fails(db, offender, `select public.post_create('post', 'hello again', 'public')`), /restricted/);
    assert.match(await fails(db, offender, `insert into public.community_messages (community_id, channel, user_id, body) values ('global', 'general-chat', $1, 'hello')`, [offender]), /restricted/);
    assert.ok((await as(db, offender, `select * from public.my_moderation()`)).some((x) => x.kind === 'restriction' && x.active));
    const [{ a }] = await as(db, offender, `select public.appeal_create($1, null, 'I misunderstood the rules, sorry.') as a`, [r]);
    await as(db, M, `select public.mod_decide_appeal($1, true, 'Accepted')`, [a]);
    await as(db, offender, `select public.post_create('post', 'thanks', 'public')`);
  });
  test('moderators cannot promote anyone; admins can', async () => {
    assert.match(await fails(db, M, `select public.admin_set_role($1, 'moderator')`, [A]), /admins only/);
  });
});

describe('challenges and rankings', () => {
  test('join, progress from verified XP, badge, invite', async () => {
    await db.query(`update public.events set starts = current_date - 3, ends = current_date + 3, required_days = 1 where id = 'discipline-7-2026-11'`);
    await as(db, A, `select public.event_join('discipline-7-2026-11', true)`);
    await as(db, A, `select public.award_xp(40, 'Morning run', 'habit', 'ref-1')`);
    const [p] = await as(db, A, `select * from public.event_progress('discipline-7-2026-11')`);
    assert.equal(p.joined, true); assert.equal(p.active_days, 1); assert.equal(p.completed, true);
    assert.equal((await as(db, A, `select public.event_claim('discipline-7-2026-11') as ok`))[0].ok, true);
    assert.equal((await as(db, B, `select * from public.my_badges($1)`, [A])).length, 1);
    await as(db, A, `select public.event_invite('discipline-7-2026-11', $1)`, [B]);
    assert.ok((await as(db, B, 'select * from public.my_notifications()')).some((x) => x.kind === 'challenge_invite'));
    assert.match(await fails(db, A, `insert into public.event_badges (user_id, event_id) values ($1, 'winter-arc-2026')`, [A]), /permission denied/);
    assert.equal((await as(db, A, `select public.realtime_topic_allowed('room:event:discipline-7-2026-11') as ok`))[0].ok, true);
    assert.equal((await as(db, D, `select public.realtime_topic_allowed('room:event:discipline-7-2026-11') as ok`))[0].ok, false);
  });
  test('rankings update from server-checked XP only; daily cap applies; private profiles hidden', async () => {
    await as(db, B, `select public.award_xp(300, 'Big day', 'habit', 'ref-b1')`);
    assert.equal((await as(db, B, `select public.award_xp(300, 'More', 'habit', 'ref-b2') as g`))[0].g, 0, 'daily cap');
    let board = await as(db, C, `select * from public.leaderboard('global', 'week', 10)`);
    assert.equal(board[0].user_id, B); assert.equal(board[0].xp, 300);
    assert.ok((await as(db, C, `select * from public.leaderboard('global', 'month', 10)`)).length >= 2);
    assert.match(await fails(db, B, `insert into public.xp_events (user_id, amount, label, source, ref) values ($1, 300, 'x', 'habit', 'forged')`, [B]), /row-level security/);
    await as(db, B, 'update public.profiles set private_profile = true where id = $1', [B]);
    board = await as(db, C, `select * from public.leaderboard('global', 'week', 10)`);
    assert.equal(board.some((r) => r.user_id === B), false);
    await as(db, B, 'update public.profiles set private_profile = false where id = $1', [B]);
    const friendsBoard = await as(db, A, `select * from public.leaderboard('friends', 'week', 10)`);
    assert.ok(friendsBoard.some((r) => r.user_id === B));
  });
  test('today / week / month / all are separate windows; no XP in a window means not on that board', async () => {
    // C earned XP only 3 days ago: on the week, month (if same month) and all-time boards, not today's.
    await db.query(`insert into public.xp_events (user_id, day, amount, label, source, ref) values ($1, (now() at time zone 'utc')::date - 3, 120, 'Earlier', 'habit', 'ref-c-old')`, [C]);
    const today = await as(db, A, `select * from public.leaderboard('global', 'today', 50)`);
    assert.equal(today.some((r) => r.user_id === C), false, 'no XP today → not on today’s board');
    assert.equal(today.find((r) => r.user_id === B).xp, 300);
    const week = await as(db, A, `select * from public.leaderboard('global', 'week', 50)`);
    assert.equal(week.find((r) => r.user_id === C).xp, 120);
    const all = await as(db, A, `select * from public.leaderboard('global', 'all', 50)`);
    assert.ok(all.find((r) => r.user_id === C).xp >= 120);
    // Places follow XP and ties share a place.
    for (let i = 1; i < week.length; i++) assert.ok(week[i - 1].xp >= week[i].xp && week[i - 1].place <= week[i].place);
    const mine = await as(db, C, `select * from public.my_place('global', 'today')`);
    assert.equal(mine.length, 0, 'my_place is empty when you have no XP in the window');
  });
});

describe('load', () => {
  test('feed and inbox stay fast with 200 users and 2,000 posts', async () => {
    const ids = [];
    for (let i = 0; i < 200; i++) ids.push(await user(db, `Load${i}`, { username: `load_${i}` }));
    await db.query(`insert into public.activity (user_id, kind, body, visibility) select (array[${ids.map((x) => `'${x}'::uuid`).join(',')}])[1 + (g % 200)], 'post', 'post ' || g, 'public' from generate_series(1, 2000) g`);
    await db.query(`insert into public.friendships (user_a, user_b, requested_by, status) select least($1::uuid, u), greatest($1::uuid, u), $1, 'accepted' from unnest($2::uuid[]) u on conflict do nothing`, [A, ids.slice(0, 50)]);
    let t = performance.now();
    await as(db, A, `select * from public.feed('discover', null, 30)`);
    const discover = performance.now() - t;
    t = performance.now();
    await as(db, A, `select * from public.feed('all', null, 30)`);
    const all = performance.now() - t;
    t = performance.now();
    await as(db, A, `select * from public.dm_inbox()`);
    const inbox = performance.now() - t;
    console.log(`  feed(discover) ${discover.toFixed(0)} ms · feed(all) ${all.toFixed(0)} ms · inbox ${inbox.toFixed(0)} ms (PGlite/WASM, single connection)`);
    assert.ok(discover < 5000 && all < 5000 && inbox < 2000);
  });
});

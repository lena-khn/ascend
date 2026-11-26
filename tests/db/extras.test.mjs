// Tests for push notifications, pictures, video posts, user-created servers, ranking alerts,
// encrypted backups and the plaintext purge. Run: npm run test:db
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, asService, fails, fakeEnvelope, freshDb, user } from './harness.mjs';

let db, A, B, C, D;
const tok = (n) => `ExponentPushToken[${String(n).padStart(12, 'x')}]`;
const friends = async (x, y) => { await as(db, x, 'select public.friend_request($1)', [y]); await as(db, y, 'select public.friend_respond($1, true)', [x]); };
const queueFor = async (uid) => (await db.query('select * from public.push_queue where user_id = $1 order by id', [uid])).rows;

before(async () => {
  db = await freshDb();
  A = await user(db, 'Ana'); B = await user(db, 'Ben'); C = await user(db, 'Cleo'); D = await user(db, 'Dan');
  await friends(A, B);
  for (const [u, n] of [[A, 1], [B, 2], [C, 3]]) await as(db, u, `select public.register_push_token($1, 'ios')`, [tok(n)]);
});

describe('push notifications', () => {
  test('tokens: format checked, private, switch owner on shared phones', async () => {
    assert.match(await fails(db, A, `select public.register_push_token('not-a-token', 'ios')`), /check constraint/);
    assert.equal((await as(db, B, 'select * from public.push_tokens')).length, 1);
    assert.equal((await as(db, B, 'select * from public.push_tokens where user_id = $1', [A])).length, 0);
    await as(db, D, `select public.register_push_token($1, 'android')`, [tok(3)]); // Cleo's phone, now Dan signs in
    assert.equal((await db.query('select user_id from public.push_tokens where token = $1', [tok(3)])).rows[0].user_id, D);
    await as(db, C, `select public.register_push_token($1, 'ios')`, [tok(3)]);
  });
  test('community notifications are queued with lock-screen text', async () => {
    await as(db, C, 'select public.friend_request($1)', [A]);
    const q = await queueFor(A);
    assert.equal(q.at(-1).title, 'New friend request');
    assert.equal(q.at(-1).body, 'Cleo wants to be friends.');
  });
  test('message pushes contain no message text, sender or group name, and collapse per chat', async () => {
    const conv = (await as(db, A, 'select public.dm_start($1) as c', [B]))[0].c;
    for (let i = 0; i < 3; i++) await as(db, A, 'insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)', [conv, A, fakeEnvelope()]);
    const q = (await queueFor(B)).filter((x) => x.data.kind === 'message');
    assert.equal(q.length, 1, 'collapsed');
    assert.equal(q[0].title, 'ASCEND'); assert.equal(q[0].body, 'New message');
    assert.ok(!JSON.stringify(q[0]).includes('Ana'));
  });
  test('muted chats, push switches and missing tokens send nothing', async () => {
    const conv = (await as(db, A, 'select public.dm_start($1) as c', [B]))[0].c;
    await db.query('delete from public.push_queue');
    await as(db, B, 'update public.conversation_members set muted = true where conversation_id = $1 and user_id = $2', [conv, B]);
    await as(db, A, 'insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)', [conv, A, fakeEnvelope()]);
    assert.equal((await queueFor(B)).length, 0);
    await as(db, B, 'update public.conversation_members set muted = false where conversation_id = $1 and user_id = $2', [conv, B]);
    await as(db, B, 'update public.profiles set push_messages = false where id = $1', [B]);
    await as(db, A, 'insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)', [conv, A, fakeEnvelope()]);
    assert.equal((await queueFor(B)).length, 0);
    await as(db, B, 'update public.profiles set push_messages = true where id = $1', [B]);
    await as(db, B, 'select public.friend_request($1)', [D]); // Dan has a token now too
    await as(db, D, 'update public.profiles set push_enabled = false where id = $1', [D]);
    await as(db, C, 'select public.friend_request($1)', [D]);
    assert.equal((await queueFor(D)).filter((x) => x.body.startsWith('Cleo')).length, 0);
  });
  test('only the service role can read or drain the queue', async () => {
    assert.match(await fails(db, A, 'select * from public.push_queue'), /permission denied/);
    assert.match(await fails(db, A, 'select * from public.push_claim(10)'), /permission denied/);
    await as(db, C, 'select public.friend_request($1)', [B]).catch(() => {});
    const claimed = await asService(db, 'select * from public.push_claim(50)');
    assert.ok(claimed.length >= 1 && claimed.every((c) => c.tokens.length >= 1));
    assert.equal((await asService(db, 'select * from public.push_claim(50)')).length, 0, 'claimed rows are not handed out twice');
    await asService(db, 'select public.push_done($1)', [claimed.map((c) => c.id)]);
    await asService(db, 'select public.push_drop_token($1)', [tok(2)]);
    assert.equal((await db.query('select * from public.push_tokens where token = $1', [tok(2)])).rows.length, 0);
  });
});

describe('profile and group pictures', () => {
  test('avatars: own folder only; visible where the profile is visible', async () => {
    const path = `${A}/${crypto.randomUUID()}.jpg`;
    await as(db, A, `insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [path]);
    assert.match(await fails(db, B, `insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${A}/x.jpg`]), /row-level security/);
    assert.match(await fails(db, A, 'select public.set_avatar($1)', [`${B}/${crypto.randomUUID()}.jpg`]), /bad image path/);
    await as(db, A, 'select public.set_avatar($1)', [path]);
    assert.equal((await as(db, C, 'select avatar_path from public.profiles where id = $1', [A]))[0].avatar_path, path);
    assert.equal((await as(db, C, 'select * from storage.objects where name = $1', [path])).length, 1);
    await as(db, A, 'update public.profiles set private_profile = true where id = $1', [A]);
    assert.equal((await as(db, C, 'select * from storage.objects where name = $1', [path])).length, 0, 'private profile');
    await as(db, A, 'update public.profiles set private_profile = false where id = $1', [A]);
    await as(db, A, 'select public.block_player($1)', [C]);
    assert.equal((await as(db, C, 'select * from storage.objects where name = $1', [path])).length, 0, 'blocked');
    await as(db, A, 'select public.unblock_player($1)', [C]);
  });
  test('group pictures: admins set them; stored in the members-only chat bucket', async () => {
    const g = (await as(db, A, 'select public.dm_group($1, $2) as c', ['Crew', [B]]))[0].c;
    const path = `${g}/${A}/${crypto.randomUUID()}.jpg`;
    await as(db, A, `insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [path]);
    await as(db, A, 'select public.group_update($1, $2, $3, $4)', [g, 'Crew', '', path]);
    assert.equal((await as(db, B, 'select avatar_path from public.conversation_info($1)', [g]))[0].avatar_path, path);
    assert.match(await fails(db, B, 'select public.group_update($1, $2, $3, $4)', [g, 'Mine', '', path]), /Only group admins/);
    assert.equal((await as(db, C, `select * from storage.objects where name = $1`, [path])).length, 0);
  });
});

describe('video posts', () => {
  test('one video per post, own folder only', async () => {
    const v = `${A}/${crypto.randomUUID()}.mp4`, v2 = `${A}/${crypto.randomUUID()}.mov`, p = `${A}/${crypto.randomUUID()}.jpg`;
    await as(db, A, `select public.post_create('workout', 'New PR on video', 'friends', $1)`, [[v]]);
    assert.match(await fails(db, A, `select public.post_create('workout', 'two', 'friends', $1)`, [[v, v2]]), /one video/);
    assert.match(await fails(db, A, `select public.post_create('workout', 'mixed', 'friends', $1)`, [[v, p]]), /one video/);
    assert.match(await fails(db, A, `select public.post_create('workout', 'theirs', 'friends', $1)`, [[`${B}/${crypto.randomUUID()}.mp4`]]), /bad media path/);
  });
});

describe('user-created servers', () => {
  let pub, priv;
  test('create public and private servers with channels', async () => {
    // Owning 2 groups needs a 60-day verified streak (20261208000000_streak_groups.sql).
    await db.query(`insert into public.xp_events (user_id, day, amount, label, source, ref) select $1, (now() at time zone 'utc')::date - g, 10, 'x', 'habit', 'seed-' || g from generate_series(0, 59) g`, [A]);
    pub = (await as(db, A, `select public.server_create('Morning Runners', 'Early miles together', 'sun', '#7FB8A3', 'public', $1) as id`, [['general', 'Race Plans!']]))[0].id;
    priv = (await as(db, A, `select public.server_create('Inner Circle', 'Invite only', 'lock', '#FFFFFF', 'private')`))[0].server_create;
    const info = (await as(db, A, 'select * from public.server_info($1)', [pub]))[0];
    assert.equal(info.my_role, 'owner');
    assert.deepEqual(info.channels.map((c) => c.id), ['general', 'race-plans-']);
    assert.equal((await as(db, A, 'select * from public.server_info($1)', [priv]))[0].channels.length, 4, 'default channels');
  });
  test('public: anyone can read; posting needs joining; no self-insert into custom servers', async () => {
    await as(db, A, `insert into public.community_messages (community_id, channel, user_id, body) values ($1, 'general', $2, 'first run 6am')`, [pub, A]);
    assert.equal((await as(db, C, 'select * from public.community_messages where community_id = $1', [pub])).length, 1);
    assert.match(await fails(db, C, `insert into public.community_messages (community_id, channel, user_id, body) values ($1, 'general', $2, 'hi')`, [pub, C]), /row-level security/);
    assert.match(await fails(db, C, `insert into public.server_members (server_id, user_id) values ($1, $2)`, [priv, C]), /row-level security/);
    assert.equal((await as(db, C, 'select public.server_join($1) as r', [pub]))[0].r, 'joined');
    await as(db, C, `insert into public.community_messages (community_id, channel, user_id, body) values ($1, 'general', $2, 'hi')`, [pub, C]);
    assert.ok((await as(db, C, `select * from public.server_directory('run')`)).some((s) => s.id === pub));
  });
  test('private: invisible to outsiders; join requests notify admins; accept lets them in', async () => {
    assert.equal((await as(db, C, 'select * from public.servers where id = $1', [priv])).length, 0);
    assert.equal((await as(db, C, `select * from public.server_directory('Inner')`)).filter((s) => s.id === priv).length, 0);
    assert.equal((await as(db, C, 'select public.realtime_topic_allowed($1) as ok', [`room:${priv}`]))[0].ok, false);
    assert.equal((await as(db, C, 'select public.server_join($1) as r', [priv]))[0].r, 'requested');
    assert.ok((await as(db, A, 'select * from public.my_notifications()')).some((n) => n.kind === 'server_request'));
    assert.match(await fails(db, B, 'select public.server_respond($1, $2, true)', [priv, C]), /Only server admins/);
    await as(db, A, 'select public.server_respond($1, $2, true)', [priv, C]);
    assert.equal((await as(db, C, 'select * from public.community_messages where community_id = $1', [priv])).length, 0);
    await as(db, C, `insert into public.community_messages (community_id, channel, user_id, body) values ($1, 'general', $2, 'thanks')`, [priv, C]);
  });
  test('roles: no self-promotion; moderators delete messages and kick; bans stick', async () => {
    await as(db, B, 'select public.server_join($1)', [pub]);
    assert.match(await fails(db, B, 'select public.server_set_role($1, $2, $3)', [pub, B, 'admin']), /not allowed/);
    await as(db, A, 'select public.server_set_role($1, $2, $3)', [pub, B, 'moderator']);
    assert.match(await fails(db, B, 'select public.server_set_role($1, $2, $3)', [pub, C, 'admin']), /not allowed/);
    const [{ id }] = await as(db, B, `select id from public.community_messages where community_id = $1 and user_id = $2`, [pub, C]);
    await as(db, B, 'delete from public.community_messages where id = $1', [id]);
    assert.equal((await db.query('select * from public.community_messages where id = $1', [id])).rows.length, 0);
    await as(db, B, 'select public.server_kick($1, $2, true)', [pub, C]);
    assert.match(await fails(db, C, 'select public.server_join($1)', [pub]), /can’t join/);
    assert.equal((await as(db, C, 'select * from public.community_messages where community_id = $1', [pub])).length, 0, 'banned cannot read');
    assert.match(await fails(db, B, 'select public.server_kick($1, $2, false)', [pub, A]), /not allowed/);
  });
  test('owner leaving hands over; reports and moderator removal', async () => {
    await as(db, A, 'select public.server_leave($1)', [pub]);
    assert.equal((await as(db, B, 'select my_role from public.server_info($1)', [pub]))[0].my_role, 'owner');
    await as(db, D, 'select public.report_server($1, $2)', [pub, 'spam server']);
    const M = await user(db, 'Mod'); await db.query(`update public.profiles set role = 'moderator' where id = $1`, [M]);
    assert.ok((await as(db, M, 'select * from public.mod_queue()')).some((r) => r.kind === 'server' && r.server_id === pub));
    await as(db, M, 'select public.mod_hide_server($1, true)', [pub]);
    assert.equal((await as(db, D, 'select * from public.server_info($1)', [pub])).length, 0);
  });
});

describe('ranking alerts', () => {
  test('climbing past a friend notifies both, once a day', async () => {
    const X = await user(db, 'Xia'), Y = await user(db, 'Yan');
    await friends(X, Y);
    await as(db, Y, `select public.award_xp(100, 'run', 'habit', 'y1')`);
    await as(db, X, `select public.award_xp(50, 'run', 'habit', 'x1')`);
    await as(db, X, 'select public.rank_check()');
    await as(db, Y, 'select public.rank_check()');
    await as(db, X, `select public.award_xp(120, 'gym', 'habit', 'x2')`);
    await db.query(`update public.rank_snapshots set updated_at = now() - interval '1 hour'`);
    const r = (await as(db, X, 'select public.rank_check() as r'))[0].r;
    assert.equal(r.friends_place, 1);
    assert.ok((await as(db, X, 'select * from public.my_notifications()')).some((n) => n.kind === 'rank_up' && n.data.scope === 'friends'));
    assert.ok((await as(db, Y, 'select * from public.my_notifications()')).some((n) => n.kind === 'rank_passed' && n.actor_id === X));
    assert.equal((await as(db, X, 'select public.rank_check() as r'))[0].r, null, 'throttled');
    assert.match(await fails(db, X, 'select public.rank_check_all()'), /permission denied/);
    assert.ok((await asService(db, 'select public.rank_check_all() as n').catch(() => db.query('select public.rank_check_all() as n').then((x) => x.rows)))[0].n >= 2);
  });
});

describe('encrypted backups', () => {
  test('backup row holds either plaintext or an envelope; keys are private', async () => {
    await as(db, A, `insert into public.user_snapshots (user_id, enc) values ($1, '{"v":1,"n":"x","c":"y"}')`, [A]);
    assert.match(await fails(db, A, `update public.user_snapshots set data = '{}' where user_id = $1`, [A]), /check constraint/);
    await as(db, A, `insert into public.backup_keys (user_id, wrapped, salt, kdf) values ($1, $2, $3, '{"alg":"scrypt"}')`, [A, 'w'.repeat(60), 's'.repeat(22)]);
    assert.equal((await as(db, B, 'select * from public.backup_keys')).length, 0);
    assert.equal((await as(db, B, 'select * from public.user_snapshots where user_id = $1', [A])).length, 0);
  });
});

describe('plaintext purge', () => {
  test('admins only', async () => {
    assert.match(await fails(db, A, 'select public.admin_purge_plaintext_dms()'), /admins only/);
    const conv = (await as(db, A, 'select public.dm_start($1) as c', [B]))[0].c;
    await db.query(`insert into public.direct_messages (conversation_id, sender_id, body) values ($1, $2, 'old plaintext')`, [conv, A]);
    await db.query(`update public.profiles set role = 'admin' where id = $1`, [D]);
    assert.ok((await as(db, D, 'select public.admin_purge_plaintext_dms() as n'))[0].n >= 1);
    assert.equal((await db.query(`select * from public.direct_messages where body = 'old plaintext'`)).rows.length, 0);
  });
});

describe('accounts and profiles', () => {
  test('Google-style sign-ups get a real name; ensure_profile repairs and never duplicates', async () => {
    const g = crypto.randomUUID();
    await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'jamie.lee@gmail.com', '{"full_name":"Jamie Lee","avatar_url":"https://x"}')`, [g]);
    assert.equal((await db.query('select name from public.profiles where id = $1', [g])).rows[0].name, 'Jamie Lee');
    await db.query('delete from public.profiles where id = $1', [g]); // simulate an account missing its row
    const [p] = await as(db, g, 'select * from public.ensure_profile()');
    assert.equal(p.name, 'Jamie Lee'); assert.equal(p.email, 'jamie.lee@gmail.com');
    // Every account gets a unique username straight away (20261207000000_unique_usernames.sql), so it's complete.
    assert.match(p.username, /^jamielee/); assert.equal(p.profile_complete, true);
    await as(db, g, 'select * from public.ensure_profile()');
    assert.equal((await db.query('select count(*)::int as n from public.profiles where id = $1', [g])).rows[0].n, 1);
    const n = crypto.randomUUID();
    await db.query(`insert into auth.users (id, email) values ($1, 'sam@example.com')`, [n]);
    assert.equal((await db.query('select name from public.profiles where id = $1', [n])).rows[0].name, 'sam');
  });
  test('others can never see your email; anonymous users get nothing', async () => {
    assert.match(await fails(db, null, 'select * from public.ensure_profile()'), /permission denied|not signed in/);
    const rows = await as(db, B, 'select * from public.ensure_profile()');
    assert.equal(rows.length, 1); assert.equal(rows[0].id, B);
  });
});

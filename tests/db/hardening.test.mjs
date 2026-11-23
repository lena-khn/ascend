// Launch hardening: spam checks, repeat-flood guard, automatic temporary mute, quiet hours for
// pushes, and notification defaults that match the app. Run: npm run test:db
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, fails, freshDb, user } from './harness.mjs';

let db, A, B, newbie;
const MSG = `insert into public.community_messages (community_id, channel, user_id, body) values ($1, $2, $3, $4)`;
const say = (uid, body, room = 'global', ch = 'off-topic') => as(db, uid, MSG, [room, ch, uid, body]);
const blocked = (uid, body, room = 'global', ch = 'off-topic') => fails(db, uid, MSG, [room, ch, uid, body]);
const tok = (n) => `ExponentPushToken[hardening-test-${n}xxxx]`;

before(async () => {
  db = await freshDb();
  A = await user(db, 'Ana', { ageDays: 30 });
  B = await user(db, 'Ben', { ageDays: 30 });
  newbie = await user(db, 'Nia', { ageDays: 2 });
});

describe('spam checks on public text', () => {
  test('ordinary messages, links from older accounts and a few mentions are fine', async () => {
    await say(A, 'Morning everyone, day 12 done!');
    await say(A, 'Good read: https://example.com/habits');
    await say(A, 'thanks @ben @nia');
  });
  test('scam phrases, chat invites from new accounts, mass mentions, link dumps and repeated characters are blocked', async () => {
    assert.match(await blocked(A, 'Crypto giveaway, double your bitcoin today'), /looks like spam/);
    assert.match(await blocked(newbie, 'join t.me/mygroup'), /after your first week/);
    assert.match(await blocked(A, Array.from({ length: 9 }, (_, i) => `@user${i}`).join(' ')), /at most 8/);
    assert.match(await blocked(A, 'a http://1.io b http://2.io c http://3.io d http://4.io'), /3 links/);
    assert.match(await blocked(A, 'wow' + '!'.repeat(40)), /repeated characters/);
  });
  test('the same text posted 3 times in 10 minutes across rooms is stopped', async () => {
    const t = 'Check out my new program, link in bio';
    // Spaced out (the 2-minute duplicate rule already stops quick repeats).
    const older = () => db.query(`update public.community_messages set created_at = created_at - interval '3 minutes' where user_id = $1`, [B]);
    await say(B, t, 'global', 'off-topic'); await older();
    await say(B, t, 'global', 'general-chat'); await older();
    await say(B, t, 'fitness', 'general-chat'); await older();
    assert.match(await blocked(B, t, 'global', 'wins'), /a few times already/);
  });
});

describe('automatic temporary mute', () => {
  test('5 established accounts reporting public posts mutes for 24 hours; new accounts and profile reports do not count', async () => {
    const troll = await user(db, 'Troll', { ageDays: 10 });
    const [{ id }] = await as(db, troll, MSG + ' returning id', ['global', 'off-topic', troll, 'you are all losers']);
    const restricted = async () => (await db.query('select public.is_restricted($1) as r', [troll])).rows[0].r;
    for (let i = 0; i < 5; i++) {
      const r = await user(db, `New${i}`, { ageDays: 1 });
      await as(db, r, `select public.report_content('room_message', $1, null, 'harassment')`, [id]);
    }
    assert.equal(await restricted(), false, 'brand-new accounts cannot brigade');
    const olds = [];
    for (let i = 0; i < 5; i++) olds.push(await user(db, `Old${i}`, { ageDays: 40 }));
    for (const r of olds) await as(db, r, `select public.report_content('user', null, $1, 'harassment')`, [troll]);
    assert.equal(await restricted(), false, 'profile reports alone do not mute');
    for (const r of olds) await as(db, r, `select public.report_content('room_message', $1, null, 'harassment')`, [id]);
    const [x] = (await db.query(`select kind, until > now() + interval '23 hours' as day from public.restrictions where user_id = $1`, [troll])).rows;
    assert.equal(x.kind, 'mute');
    assert.equal(x.day, true);
    assert.match(await blocked(troll, 'hello again'), /restricted/);
    assert.ok((await as(db, troll, 'select * from public.my_notifications(20)')).some((n) => n.kind === 'moderation'));
  });
});

describe('notifications and pushes', () => {
  test('opt-in kinds are off by default on the server, like in the app', async () => {
    await db.query(`select public.notify($1, 'challenge_overtaken', $2, '{"ref":"x"}')`, [A, B]);
    await db.query(`select public.notify($1, 'challenge_milestone', null, '{"ref":"y"}')`, [A]);
    const kinds = (await as(db, A, 'select kind from public.my_notifications(50)')).map((n) => n.kind);
    assert.ok(!kinds.includes('challenge_overtaken'));
    assert.ok(kinds.includes('challenge_milestone'));
  });
  test('quiet hours: no push during them (time-zone aware); moderation notices still go through', async () => {
    await as(db, B, `select public.register_push_token($1, 'ios')`, [tok(1)]);
    await db.query('update public.profiles set push_enabled = true where id = $1', [B]);
    const now = (await db.query(`select extract(hour from now() at time zone 'Asia/Karachi')::int as h`)).rows[0].h;
    const fmt = (x) => `${String((x + 24) % 24).padStart(2, '0')}:00`;
    await as(db, B, `update public.profiles set quiet_start = $2, quiet_end = $3, time_zone = 'Asia/Karachi' where id = $1`, [B, fmt(now - 1), fmt(now + 1)]);
    const pending = async () => Number((await db.query('select count(*) as n from public.push_queue where user_id = $1', [B])).rows[0].n);
    const start = await pending();
    await db.query(`select public.notify($1, 'challenge_milestone', null, '{"ref":"q1"}')`, [B]);
    assert.equal(await pending(), start, 'quiet now: nothing queued');
    await db.query(`select public.notify($1, 'moderation', null, '{"ref":"q2","action":"removed"}')`, [B]);
    assert.equal(await pending(), start + 1, 'moderation notices are not silenced');
    await as(db, B, 'update public.profiles set quiet_start = $2, quiet_end = $3 where id = $1', [B, fmt(now + 2), fmt(now + 4)]);
    await db.query(`select public.notify($1, 'challenge_milestone', null, '{"ref":"q3"}')`, [B]);
    assert.equal(await pending(), start + 2, 'outside quiet hours: queued');
    assert.match(await fails(db, B, `update public.profiles set quiet_start = '25:99' where id = $1`, [B]), /check constraint/);
  });
});

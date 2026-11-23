// Community challenges: creation, discovery, joining, check-ins, leaderboards, shared streaks,
// announcements, rewards, teams, proof review, notifications, privacy and fairness.
// Run: npm run test:db
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { as, fails, freshDb, user } from './harness.mjs';

let db, A, B, C, D, E;
const today = async () => (await db.query('select public.utc_today() as d')).rows[0].d.toISOString().slice(0, 10);
const friends = async (x, y) => { await as(db, x, 'select public.friend_request($1)', [y]); await as(db, y, 'select public.friend_respond($1, true)', [x]); };
const create = (uid, p) => as(db, uid, 'select public.challenge_create($1) as id', [JSON.stringify(p)]).then((r) => r[0].id);
const checkin = (uid, id, day, extra = {}) => as(db, uid, 'select public.challenge_checkin($1, $2, $3, $4, $5) as s', [id, day, extra.minutes ?? 0, extra.note ?? '', extra.proof ?? null]).then((r) => r[0].s);
const notes = (uid) => as(db, uid, 'select * from public.my_notifications(200)');
// Back-fill history (as the database itself) so streaks over many days can be tested today.
const history = async (id, uid, days) => {
  for (const d of days) await db.query(`insert into public.challenge_checkins (event_id, user_id, day) values ($1, $2, public.utc_today() - $3::int) on conflict do nothing`, [id, uid, d]);
};

before(async () => {
  db = await freshDb();
  A = await user(db, 'Alex'); B = await user(db, 'Bea'); C = await user(db, 'Cal'); D = await user(db, 'Dee'); E = await user(db, 'Eve');
  await friends(A, B); await friends(A, C);
  // Creating a challenge unlocks at 2,500 XP: these people earned 2,700 last month (old enough not to touch this week's caps).
  for (const u of [A, B, C, D, E]) for (let i = 0; i < 9; i++) {
    await db.query(`insert into public.xp_events (user_id, day, amount, label, source, ref) values ($1, public.utc_today() - 30 - $2::int, 300, 'Past missions', 'habit', 'seed:' || $2::text)`, [u, i]);
  }
  // "Someone joined" and "someone moved ahead" are opt-in; these people switched them on.
  await db.query(`update public.profiles set notify_prefs = '{"challenge_joined": true, "challenge_overtaken": true}' where id = any($1)`, [[A, C]]);
});

describe('unlocking challenge creation', () => {
  test('below 2,500 XP you can join but not create; the app sees your progress; moderators are exempt', async () => {
    const newbie = await user(db, 'Gate tester', { username: 'gatetester' });
    await db.query(`insert into public.xp_events (user_id, amount, label, source, ref) values ($1, 300, 'Missions', 'habit', 'n1')`, [newbie]);
    const [st] = await as(db, newbie, 'select * from public.challenge_create_status()');
    assert.deepEqual([st.xp, st.needed, st.allowed], [300, 2500, false]);
    assert.match(await fails(db, newbie, 'select public.challenge_create($1)', [JSON.stringify({ title: 'Too early' })]), /unlocks at 2,500 XP\. You have 300/);
    for (let i = 0; i < 8; i++) await db.query(`insert into public.xp_events (user_id, day, amount, label, source, ref) values ($1, public.utc_today() - 40, 300, 'Missions', 'habit', 'm' || $2::text)`, [newbie, i]);
    assert.equal((await as(db, newbie, 'select * from public.challenge_create_status()'))[0].allowed, true);
    assert.ok(await create(newbie, { title: 'Now unlocked' }));
    const mod = await user(db, 'Gate mod', { username: 'gatemod' });
    await db.query(`update public.profiles set role = 'moderator' where id = $1`, [mod]);
    assert.ok(await create(mod, { title: 'Moderator challenge' }));
  });
});

describe('creating and discovering challenges', () => {
  let id;
  test('anyone can create a 30-day challenge; the creator joins automatically', async () => {
    id = await create(A, { title: '30-Day Discipline Challenge', description: 'Morning routine every day.', category: 'discipline', rules: ['Check in once a day', 'Rest when you need to'], xp_reward: 300 });
    const [info] = await as(db, B, 'select * from public.challenge_info($1)', [id]);
    assert.equal(info.creator_name, 'Alex'); assert.equal(info.participants, 1); assert.equal(info.required, 30);
    assert.equal(info.ends.toISOString().slice(0, 10) > info.starts.toISOString().slice(0, 10), true);
  });
  test('others discover it (search, category, trending) and join', async () => {
    assert.ok((await as(db, D, `select * from public.challenge_directory('discipline', '', 'all')`)).some((c) => c.id === id));
    assert.ok((await as(db, D, `select * from public.challenge_directory('', 'discipline', 'popular')`)).some((c) => c.id === id));
    for (const u of [B, C, D]) await as(db, u, 'select public.event_join($1, true)', [id]);
    assert.equal((await as(db, A, 'select * from public.challenge_info($1)', [id]))[0].participants, 4);
    assert.ok((await notes(A)).some((n) => n.kind === 'challenge_joined'));
  });
  test('spam protection: duplicate names and more than 5 a day are refused; links wait for new accounts', async () => {
    assert.match(await fails(db, A, 'select public.challenge_create($1)', [JSON.stringify({ title: '30-day discipline challenge' })]), /already run a challenge with this name/);
    for (let i = 0; i < 4; i++) await create(A, { title: `Reading sprint ${i}` });
    assert.match(await fails(db, A, 'select public.challenge_create($1)', [JSON.stringify({ title: 'One too many' })]), /up to 5 challenges a day/);
    const newbie = await user(db, 'Newbie', { ageDays: 0 });
    assert.match(await fails(db, newbie, 'select public.challenge_create($1)', [JSON.stringify({ title: 'Free money', description: 'see https://x.example' })]), /links/);    // A new day: the daily creation quota resets (simulated by backdating).
    await db.query(`update public.events set created_at = now() - interval '2 days'`);
  });
  test('invite-only challenges: invisible until invited; friends can be invited', async () => {
    const priv = await create(B, { title: 'Bea and friends', visibility: 'invite' });
    assert.equal((await as(db, C, `select * from public.challenge_directory('', '', 'all')`)).some((c) => c.id === priv), false);
    assert.match(await fails(db, C, 'select public.event_join($1, true)', [priv]), /not found|invitation-only/);
    await friends(B, C);
    await as(db, B, 'select public.event_invite($1, $2)', [priv, C]);
    assert.ok((await notes(C)).some((n) => n.kind === 'challenge_invite'));
    await as(db, C, 'select public.event_join($1, true)', [priv]);
  });
});

describe('recording progress fairly', () => {
  let id;
  before(async () => { id = await create(C, { title: 'Daily workout', track: 'workout', xp_reward: 300 }); for (const u of [A, B]) await as(db, u, 'select public.event_join($1, true)', [id]); });
  test('one completion per day; only through the server; only your own', async () => {
    const t = await today();
    assert.equal(await checkin(A, id, t), 'valid');
    assert.match(await fails(db, A, 'select public.challenge_checkin($1, $2)', [id, t]), /Already recorded/);
    assert.match(await fails(db, A, `insert into public.challenge_checkins (event_id, user_id, day) values ($1, $2, $3)`, [id, B, t]), /permission denied/);
    assert.match(await fails(db, A, `update public.challenge_checkins set status = 'valid' where event_id = $1`, [id]), /permission denied/);
    assert.match(await fails(db, A, 'select public.challenge_checkin($1, public.utc_today() - 5)', [id]), /today only/);
    assert.match(await fails(db, E, 'select public.challenge_checkin($1, $2)', [id, t]), /Join the challenge first/);
  });
  test('workout completions are marked verified only when a real workout was logged', async () => {
    await as(db, B, `select public.award_xp(30, 'Push day', 'workout', 'w1')`);
    await checkin(B, id, await today());
    const rows = await as(db, A, 'select user_id, verified from public.challenge_checkins where event_id = $1', [id]);
    assert.equal(rows.find((r) => r.user_id === B).verified, true);
    assert.equal(rows.find((r) => r.user_id === A).verified, false);
  });
  test('notes and proof files are not readable by other participants', async () => {
    assert.match(await fails(db, B, 'select note from public.challenge_checkins where event_id = $1', [id]), /permission denied/);
  });
});

describe('leaderboards, shared streaks and announcements', () => {
  let id;
  before(async () => {
    id = await create(A, { title: 'Morning routine', milestones: [7, 14, 21, 30], streak_rule: 'percent', streak_percent: 60, xp_reward: 300 });
    for (const u of [B, C]) await as(db, u, 'select public.event_join($1, true)', [id]);
    await db.query(`update public.events set starts = public.utc_today() - 20 where id = $1`, [id]);
    await db.query(`update public.event_participants set joined_at = now() - interval '21 days' where event_id = $1`, [id]);
  });
  test('the leaderboard ranks by real completions and highlights today', async () => {
    await history(id, A, [1, 2, 3, 4, 5, 6]);           // 6 days, yesterday back
    await history(id, B, [1, 2, 3]);
    await checkin(B, id, await today());                 // B has 4 incl. today
    const board = await as(db, C, `select * from public.challenge_board($1, 'overall')`, [id]);
    assert.deepEqual(board.map((r) => [r.name, r.done, r.place]), [['Alex', 6, 1], ['Bea', 4, 2], ['Cal', 0, 3]]);
    const daily = await as(db, C, `select * from public.challenge_board($1, 'daily')`, [id]);
    assert.equal(daily[0].name, 'Bea'); assert.equal(daily[0].today_done, true);
    assert.equal(board.find((r) => r.name === 'Alex').streak, 6, 'today still open does not break the streak');
    const friendsOnly = await as(db, B, `select * from public.challenge_board($1, 'friends')`, [id]);
    assert.deepEqual(friendsOnly.map((r) => r.name).sort(), ['Alex', 'Bea', 'Cal'], 'Bea is friends with Alex and Cal');
    assert.equal((await as(db, D, `select * from public.challenge_board($1, 'friends')`, [id])).length, 0, 'Dee has no friends here and is not in it');
  });
  test('7-day milestone: real event → announcement, reactions and comments from others', async () => {
    await checkin(A, id, await today()); // Alex's 7th completion
    const [post] = await as(db, B, `select * from public.feed('discover', null, 50) where data ->> 'event_id' = $1 and data ->> 'type' = 'milestone'`, [id]);
    assert.ok(post, 'announcement published'); assert.match(post.body, /reached day 7 of Morning routine/);
    assert.ok((await notes(A)).some((n) => n.kind === 'challenge_milestone'));
    await as(db, B, `insert into public.activity_reactions (activity_id, user_id, emoji) values ($1, $2, 'clap')`, [post.id, B]);
    await as(db, C, `insert into public.activity_comments (activity_id, user_id, body) values ($1, $2, 'Huge, well done!')`, [post.id, C]);
    assert.equal((await as(db, A, 'select * from public.activity_comments_for($1)', [post.id])).length, 1);
    assert.deepEqual((await as(db, A, 'select * from public.challenge_feed($1)', [id])).length >= 1, true);
  });
  test('shared streak follows the rule (60% of 3 = 2 people per day)', async () => {
    const [g] = await as(db, C, 'select * from public.challenge_group($1, null)', [id]);
    assert.equal(g.members, 3); assert.equal(g.needed_now, 2); assert.equal(g.done_now, 2);
    assert.equal(g.current, 4, 'today + 3 previous days where Alex and Bea both completed');
    assert.match(g.rule, /60% of members/);
  });
  test('rest days never break a streak', async () => {
    const rest = await create(B, { title: 'Weekday reading', rest_days: [], streak_rule: 'all' });
    await db.query(`update public.events set starts = public.utc_today() - 6 where id = $1`, [rest]);
    await db.query(`update public.event_participants set joined_at = now() - interval '7 days' where event_id = $1`, [rest]);
    await history(rest, B, [1, 3, 4, 5, 6]);  // missed 2 days ago
    let [g] = await as(db, B, 'select * from public.challenge_group($1, null)', [rest]);
    assert.equal(g.current, 1);
    const dow = (await db.query(`select extract(dow from public.utc_today() - 2)::int as d`)).rows[0].d;
    await db.query(`update public.events set rest_days = array[$2::int] where id = $1`, [rest, dow]);
    [g] = await as(db, B, 'select * from public.challenge_group($1, null)', [rest]);
    assert.equal(g.current, 5, 'the missed day was a rest day, so the streak continues');
  });
  test('nudge when the group is one completion away; overtaking notifies the old leader', async () => {
    const id2 = await create(C, { title: 'Hydration', streak_rule: 'all' });
    await as(db, D, 'select public.event_join($1, true)', [id2]);
    await checkin(C, id2, await today());
    assert.ok((await notes(D)).some((n) => n.kind === 'challenge_nudge' && n.data.event_id === id2));
    await checkin(D, id2, await today());
    await db.query(`update public.events set starts = public.utc_today() - 3 where id = $1`, [id2]);
    await history(id2, D, [1]);
    await db.query(`select public.challenge_after($1, $2)`, [id2, D]);
    assert.ok((await notes(C)).some((n) => n.kind === 'challenge_overtaken' && n.actor_id === D));
  });
  test('privacy: no automatic announcement when sharing is off or the profile is private', async () => {
    const quiet = await create(B, { title: 'Quiet challenge', milestones: [1], required_days: 5 });
    await as(db, B, 'update public.profiles set share_achievements = false where id = $1', [B]);
    await checkin(B, quiet, await today());
    assert.equal((await db.query(`select count(*)::int as n from public.activity where data ->> 'event_id' = $1`, [quiet])).rows[0].n, 0);
    await as(db, B, 'update public.profiles set share_achievements = true where id = $1', [B]);
  });
});

describe('rewards', () => {
  test('completion awards a badge and capped XP once; no XP for challenges under 3 people', async () => {
    const big = await create(A, { title: 'Three day sprint', required_days: 1, xp_reward: 300 });
    for (const u of [B, C]) await as(db, u, 'select public.event_join($1, true)', [big]);
    await checkin(B, big, await today());
    const award = (await db.query(`select * from public.challenge_awards where event_id = $1 and user_id = $2 and kind = 'complete'`, [big, B])).rows[0];
    assert.equal(award.xp, 10, '≤ 10 XP per required day');
    assert.equal((await as(db, B, 'select * from public.my_badges()')).some((x) => x.event_id === big), true);
    assert.ok((await notes(B)).some((n) => n.kind === 'challenge_complete'));
    const solo = await create(E, { title: 'Just me', required_days: 1, xp_reward: 300 });
    await checkin(E, solo, await today());
    assert.equal((await db.query(`select xp from public.challenge_awards where event_id = $1 and kind = 'complete'`, [solo])).rows[0].xp, 0, 'no XP farming alone');
    assert.match(await fails(db, B, `insert into public.challenge_awards (user_id, event_id, kind, xp) values ($1, $2, 'complete', 300)`, [B, solo]), /permission denied/);
  });
  test('leaving keeps history and awards; the creator can remove someone for good', async () => {
    const id = await create(D, { title: 'Stretching', required_days: 1 });
    await as(db, E, 'select public.event_join($1, true)', [id]);
    await checkin(E, id, await today());
    await as(db, E, 'select public.event_join($1, false)', [id]);
    assert.equal((await as(db, E, `select * from public.my_challenges() where id = $1`, [id]))[0].state, 'left');
    assert.equal((await db.query(`select count(*)::int as n from public.challenge_awards where event_id = $1 and user_id = $2`, [id, E])).rows[0].n, 1);
    await as(db, E, 'select public.event_join($1, true)', [id]);
    await as(db, D, 'select public.challenge_remove($1, $2)', [id, E]);
    assert.match(await fails(db, E, 'select public.event_join($1, true)', [id]), /can’t rejoin/);
  });
});

describe('teams', () => {
  test('team scores are fair: a small consistent team beats a big inconsistent one', async () => {
    const id = await create(A, { title: 'Guild sprint', mode: 'team', required_days: 30 });
    for (const u of [B, C, D, E]) await as(db, u, 'select public.event_join($1, true)', [id]);
    const big = (await as(db, A, `select public.challenge_team_create($1, 'Big team') as t`, [id]))[0].t;
    for (const u of [B, C]) await as(db, u, 'select public.challenge_team_join($1, $2)', [id, big]);
    const small = (await as(db, D, `select public.challenge_team_create($1, 'Small team') as t`, [id]))[0].t;
    const t = await today();
    await checkin(D, id, t);                 // small team: 1/1 done
    await checkin(A, id, t); await checkin(B, id, t); // big team: 2/3 done
    const board = await as(db, E, 'select * from public.challenge_team_board($1)', [id]);
    assert.equal(board[0].team_id, small); assert.equal(board[0].consistency, 100);
    assert.equal(board[1].team_id, big); assert.equal(board[1].completions, 2); assert.equal(board[1].consistency, 67);
    assert.match(await fails(db, E, 'select public.challenge_team_create($1, $2)', ['nope', 'x']), /team challenge|Join/);
  });
});

describe('proof and moderation', () => {
  let id;
  before(async () => { id = await create(A, { title: 'Cold shower', track: 'proof', proof_rule: 'A photo of the shower timer', required_days: 2 }); await as(db, B, 'select public.event_join($1, true)', [id]); });
  test('proof submissions stay pending until the creator approves; no self-review', async () => {
    const path = `${B}/${crypto.randomUUID()}.jpg`;
    await as(db, B, `insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [path]);
    assert.match(await fails(db, B, 'select public.challenge_checkin($1, $2)', [id, await today()]), /needs a photo/);
    assert.equal(await checkin(B, id, await today(), { proof: path }), 'pending');
    assert.equal((await as(db, A, `select * from public.challenge_board($1)`, [id])).find((r) => r.user_id === B).done, 0, 'pending does not count');
    assert.ok((await notes(A)).some((n) => n.kind === 'challenge_review'));
    assert.equal((await as(db, A, 'select * from storage.objects where name = $1', [path])).length, 1, 'creator can see the proof');
    assert.equal((await as(db, C, 'select * from storage.objects where name = $1', [path])).length, 0, 'others cannot');
    assert.match(await fails(db, C, 'select public.challenge_review($1, $2, $3, true)', [id, B, await today()]), /Only the creator/);
    await as(db, A, 'select public.challenge_review($1, $2, $3, true)', [id, B, await today()]);
    assert.equal((await as(db, A, `select * from public.challenge_board($1)`, [id])).find((r) => r.user_id === B).done, 1);
  });
  test('reports reach moderators, who can remove a challenge', async () => {
    await as(db, C, `select public.report_challenge($1, null, 'Misleading', null)`, [id]);
    const M = await user(db, 'Mod'); await db.query(`update public.profiles set role = 'moderator' where id = $1`, [M]);
    assert.ok((await as(db, M, 'select * from public.mod_queue()')).some((r) => r.kind === 'challenge' && r.event_id === id));
    await as(db, M, 'select public.mod_hide_challenge($1, true)', [id]);
    assert.equal((await as(db, D, 'select * from public.challenge_info($1)', [id])).length, 0);
  });
});

describe('many people at once', () => {
  test('50 participants check in; board and shared streak stay correct and fast', async () => {
    const id = await create(A, { title: 'Big community push', streak_rule: 'percent', streak_percent: 80 });
    const people = [];
    for (let i = 0; i < 50; i++) { const u = await user(db, `P${i}`, { username: `p_${i}` }); people.push(u); await as(db, u, 'select public.event_join($1, true)', [id]); }
    const t = await today();
    for (const u of people.slice(0, 41)) await checkin(u, id, t);
    const start = performance.now();
    const board = await as(db, A, `select * from public.challenge_board($1)`, [id]);
    const [g] = await as(db, A, 'select * from public.challenge_group($1, null)', [id]);
    console.log(`  board + streak for 51 people: ${(performance.now() - start).toFixed(0)} ms (PGlite)`);
    assert.equal(board.filter((r) => r.today_done).length, 41);
    assert.equal(g.needed_now, 41); assert.equal(g.done_now, 41); assert.equal(g.current, 1);
  });
});

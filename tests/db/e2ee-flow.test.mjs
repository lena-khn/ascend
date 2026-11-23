// End-to-end: real encryption (src/lib/e2ee-core.ts) on top of the real database rules.
// Users register device keys, encrypt for whatever conversation_devices() returns, store the
// envelope, and other users decrypt what RLS lets them read. Run: npm run test:db
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { decryptMessage, devicePublic, encryptMessage, newDevice } from '../../src/lib/e2ee-core.ts';
import { as, freshDb, user } from './harness.mjs';

let db;
const people = {};

async function person(name) {
  const id = await user(db, name);
  const device = newDevice();
  const p = devicePublic(device);
  await as(db, id, 'select public.register_device($1, $2, $3)', [device.id, p.dh_pub, p.sign_pub]);
  people[name] = { id, device };
  return people[name];
}
const friends = async (a, b) => { await as(db, a.id, 'select public.friend_request($1)', [b.id]); await as(db, b.id, 'select public.friend_respond($1, true)', [a.id]); };

async function sendText(from, conv, text) {
  const recipients = await as(db, from.id, 'select * from public.conversation_devices($1)', [conv]);
  const env = encryptMessage({ conversation: conv, senderUserId: from.id, device: from.device, recipients, payload: { t: 'text', b: text } });
  await as(db, from.id, 'insert into public.direct_messages (conversation_id, sender_id, enc) values ($1, $2, $3)', [conv, from.id, JSON.stringify(env)]);
}
/** Everything `who` can read in the conversation, decrypted on "their device". */
async function readAll(who, conv) {
  const rows = await as(db, who.id, `select id, sender_id, enc from public.direct_messages where conversation_id = $1 and kind = 'text' order by id`, [conv]);
  const out = [];
  for (const r of rows) {
    const [k] = await as(db, who.id, 'select * from public.device_key($1)', [r.enc.sd]);
    assert.equal(k.user_id, r.sender_id, 'sender device belongs to the sender');
    try { out.push(decryptMessage({ conversation: conv, senderUserId: r.sender_id, senderSignPub: k.sign_pub, devices: [who.device], env: r.enc }).b); }
    catch { out.push('<cannot decrypt>'); }
  }
  return out;
}

before(async () => {
  db = await freshDb();
  for (const n of ['Ana', 'Ben', 'Cleo', 'Dan']) await person(n);
  await friends(people.Ana, people.Ben); await friends(people.Ana, people.Cleo); await friends(people.Ana, people.Dan);
});

describe('encrypted conversations through the real database', () => {
  test('two people message each other; the server only ever holds ciphertext', async () => {
    const { Ana, Ben } = people;
    const conv = (await as(db, Ana.id, 'select public.dm_start($1) as c', [Ben.id]))[0].c;
    await sendText(Ana, conv, 'Gym at 7?');
    await sendText(Ben, conv, 'Yes! Leg day.');
    assert.deepEqual(await readAll(Ben, conv), ['Gym at 7?', 'Yes! Leg day.']);
    assert.deepEqual(await readAll(Ana, conv), ['Gym at 7?', 'Yes! Leg day.']);
    const raw = JSON.stringify((await db.query('select enc, body from public.direct_messages')).rows);
    assert.ok(!raw.includes('Gym at 7') && !raw.includes('Leg day'), 'no plaintext anywhere in the table');
  });

  test('group: added member reads only new messages; removed member cannot read new ones', async () => {
    const { Ana, Ben, Cleo, Dan } = people;
    const g = (await as(db, Ana.id, 'select public.dm_group($1, $2) as c', ['Crew', [Ben.id, Cleo.id]]))[0].c;
    await sendText(Ana, g, 'before Dan');
    await new Promise((r) => setTimeout(r, 5));
    await as(db, Ana.id, 'select public.group_add($1, $2)', [g, Dan.id]);
    await sendText(Ana, g, 'welcome Dan');
    assert.deepEqual(await readAll(Dan, g), ['welcome Dan'], 'no history for new member');

    await as(db, Ana.id, 'select public.group_remove($1, $2)', [g, Cleo.id]);
    await sendText(Ana, g, 'after Cleo left');
    assert.deepEqual(await readAll(Cleo, g), [], 'removed member can no longer read rows');
    // Even if Cleo had kept a copy of the ciphertext, it is not encrypted to her device:
    const [row] = (await db.query(`select enc from public.direct_messages where conversation_id = $1 order by id desc limit 1`, [g])).rows;
    assert.equal(row.enc.k[Cleo.device.id], undefined, 'no wrapped key for the removed member');
    assert.deepEqual(await readAll(Ben, g), ['before Dan', 'welcome Dan', 'after Cleo left']);
  });

  test('a new device of the recipient is included automatically; a revoked one is not', async () => {
    const { Ana, Ben } = people;
    const conv = (await as(db, Ana.id, 'select public.dm_start($1) as c', [Ben.id]))[0].c;
    const tablet = newDevice(); const tp = devicePublic(tablet);
    await as(db, Ben.id, 'select public.register_device($1, $2, $3)', [tablet.id, tp.dh_pub, tp.sign_pub]);
    await sendText(Ana, conv, 'hi tablet');
    const benTablet = { id: Ben.id, device: tablet };
    assert.ok((await readAll(benTablet, conv)).includes('hi tablet'));
    await as(db, Ben.id, 'select public.revoke_device($1)', [tablet.id]);
    await sendText(Ana, conv, 'after revoke');
    assert.equal((await readAll(benTablet, conv)).at(-1), '<cannot decrypt>');
  });
});

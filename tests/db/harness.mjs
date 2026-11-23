// Test harness: a fresh PGlite database with the Supabase stubs and every migration applied, plus
// helpers to run SQL as a specific signed-in user (role `authenticated`, JWT `sub` = user id).
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

export async function freshDb() {
  const db = new PGlite();
  await db.exec(readFileSync(join(here, 'supabase-stub.sql'), 'utf8'));
  const dir = join(root, 'supabase', 'migrations');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    try { await db.exec(readFileSync(join(dir, f), 'utf8')); } catch (e) { throw new Error(`${f}: ${e.message}`); }
  }
  return db;
}

/** Create an auth user (the signup trigger creates the profile). Optionally backdate the account. */
export async function user(db, name, { ageDays = 3, username } = {}) {
  const id = randomUUID();
  await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, $2)`, [id, JSON.stringify({ name })]);
  await db.query(`update public.profiles set created_at = now() - make_interval(days => $2), username = $3 where id = $1`, [id, ageDays, username ?? name.toLowerCase().padEnd(3, '_')]);
  return id;
}

/** Run one statement as `uid` (null = anonymous). Returns rows. Throws Postgres errors. */
export async function as(db, uid, sql, params = [], { topic } = {}) {
  return db.transaction(async (tx) => {
    await tx.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(uid ? { sub: uid, role: 'authenticated' } : { role: 'anon' })]);
    if (topic) await tx.query(`select set_config('realtime.topic', $1, true)`, [topic]);
    const r = await tx.query(sql, params);
    return r.rows;
  });
}

/** Expect a statement to fail; returns the error message. */
export async function fails(db, uid, sql, params = []) {
  try { await as(db, uid, sql, params); } catch (e) { return e.message; }
  throw new Error(`expected failure: ${sql}`);
}

export const fakeEnvelope = (extra = {}) => JSON.stringify({ v: 1, e: 'AAAA', n: 'AAAA', c: 'ciphertext', sd: randomUUID(), sig: 'sig', k: { [randomUUID()]: { n: 'x', w: 'y' } }, ...extra });
export const b64key = (seed) => Buffer.alloc(32, seed).toString('base64');

/** Run as the service role (what the push Edge Function uses). */
export async function asService(db, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query('set local role service_role');
    return (await tx.query(sql, params)).rows;
  });
}

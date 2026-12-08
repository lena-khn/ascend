// Signing in must never replace an account's real progress with whatever was on the device.
// Runs the real src/lib/sync.ts and src/lib/local-owner.ts against a fake phone and server.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, describe, test } from 'node:test';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const g = globalThis as Any;
const blank = () => ({ profile: { name: '', onboarded: false, joinedAt: ++g.clock }, habits: [], xp: [], completions: {}, achievements: {}, character: {}, bosses: {}, quit: {}, breaks: {} });
g.clock = 1;
g.phone = new Map<string, string>();
g.server = { snapshots: new Map<string, Any>(), down: false, uploads: [] as string[] };
g.app = {
  state: blank(), subs: new Set<() => void>(),
  getState: () => ({ ...g.app.state, resetAll: () => g.app.setState(blank()) }),
  setState: (p: object) => { g.app.state = { ...g.app.state, ...p }; g.app.subs.forEach((f: () => void) => f()); },
  subscribe: (f: () => void) => { g.app.subs.add(f); return () => g.app.subs.delete(f); },
};
const STUBS: Record<string, string> = {
  '@react-native-async-storage/async-storage': `const m=globalThis.phone; export default { getItem: async (k)=>m.get(k)??null, setItem: async (k,v)=>{m.set(k,v)}, removeItem: async (k)=>{m.delete(k)} };`,
  '@/store/app': `export const useApp=globalThis.app; export const rankOf=()=>({index:0,rank:{name:''}}); export const streak=()=>0; export const totalXp=()=>0;`,
  '@/lib/backup': `export const backupMode=async()=>{ if(globalThis.server.down) throw new Error('offline'); return globalThis.server.mode ?? {kind:'plain'}; }; export const sealForUpload=async(_u,data)=>globalThis.server.mode?.kind==='locked'?null:({data,enc:null});`,
  '@/lib/backup-core': `export const openSnapshot=(_k,_u,e)=>e;`,
  '@/lib/quit-sync': `export const pullQuit=async()=>{}, pushQuit=async()=>{}, resetQuitSync=()=>{};`,
  '@/lib/session': `export const useSession=()=>null;`,
  '@/data/bosses': `export const BOSSES=[];`, '@/data/cosmetics': `export const COSMETICS=[];`, '@/data/paths': `export const pathStats=()=>[];`,
  '@/lib/supabase': `const s=globalThis.server; export const supabase={ rpc: async()=>({error:null}), from:(t)=>({
    select:()=>({eq:(_c,u)=>({maybeSingle: async()=> s.down?{data:null,error:{message:'offline'}}:{data:s.snapshots.get(u)??null,error:null}})}),
    upsert: async(r)=>{ if(s.down) return {error:{message:'offline'}}; s.snapshots.set(r.user_id, structuredClone({data:r.data,enc:r.enc})); s.uploads.push(r.user_id); return {error:null}; },
    update:()=>({eq: async()=>({error:null})}) }) };`,
};
registerHooks({
  resolve(spec, ctx, next) {
    if (spec in STUBS) return { url: `stub:${spec}`, shortCircuit: true };
    if (spec.startsWith('@/')) return next(new URL(`../src/${spec.slice(2)}.ts`, import.meta.url).href, ctx);
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    return url.startsWith('stub:') ? { format: 'module', source: STUBS[url.slice(5)], shortCircuit: true } : next(url, ctx);
  },
});

const progress = (name: string, id: string) => ({ ...blank(), profile: { name, onboarded: true, joinedAt: ++g.clock }, habits: [{ id, title: `${name} habit` }], xp: [{ id: `x-${id}`, amount: 5 }] });
const cloudName = (u: string) => g.server.snapshots.get(u)?.data?.profile.name;
const onScreen = () => g.app.state.profile.name;
let n = 0;
/** A fresh start of the app on the same phone (module memory is lost, storage stays). */
async function startApp() {
  g.app.subs.clear();
  const owner: Any = await import('../src/lib/local-owner.ts'); // remembers the owner, which is also in storage
  const sync: Any = await import(`../src/lib/sync.ts?run=${++n}`);
  return { owner, sync };
}
async function signIn(uid: string) {
  const { owner, sync } = await startApp();
  const r = await sync.restoreOnce(uid);
  const stop = sync.startSync(uid);
  await sync.flushSync();
  return { r, owner, sync, stop };
}

describe('signing in with progress already on the device', () => {
  beforeEach(async () => {
    const owner: Any = await import('../src/lib/local-owner.ts');
    await owner.forgetAccount('nobody'); // clears the remembered owner
    g.phone.clear(); g.server.snapshots.clear(); g.server.down = false; g.server.mode = undefined; g.server.uploads.length = 0; g.app.state = blank();
  });

  test('sample progress on a device never replaces an account’s real backup', async () => {
    g.server.snapshots.set('me', { data: progress('Real', 'r1'), enc: null });
    g.app.state = progress('Sample', 's1');
    const s = await signIn('me'); s.stop();
    assert.equal(s.r, 'restored');
    assert.equal(onScreen(), 'Real');
    assert.equal(cloudName('me'), 'Real');
    assert.match(g.phone.get('ascend-stash:signed-out'), /Sample/, 'kept on the phone, not destroyed');
  });

  test('a brand-new account keeps what was done before signing up', async () => {
    g.app.state = progress('New', 'n1');
    const s = await signIn('new'); s.stop();
    assert.equal(onScreen(), 'New');
    assert.equal(cloudName('new'), 'New');
  });

  test('no connection at sign-in: nothing is uploaded, and the real progress comes back later', async () => {
    g.server.snapshots.set('me', { data: progress('Real', 'r1'), enc: null });
    g.server.down = true;
    const s = await signIn('me');
    g.app.setState(progress('Started over', 'o1')); // sent through setup because nothing could be restored
    g.server.down = false;
    await s.sync.flushSync(); s.stop();
    assert.equal(cloudName('me'), 'Real');
    assert.equal(onScreen(), 'Real');
  });

  test('same account, empty phone, no connection: its backup is still safe', async () => {
    let s = await signIn('me'); s.stop(); // signed up here, never finished setup: the phone is theirs but empty
    assert.equal(g.phone.get('ascend-owner'), 'me');
    g.server.snapshots.set('me', { data: progress('Real', 'r1'), enc: null }); // set up on another phone
    g.server.down = true;
    s = await signIn('me');
    g.app.setState(progress('Started over', 'o1'));
    g.server.down = false;
    await s.sync.flushSync(); s.stop();
    assert.equal(cloudName('me'), 'Real');
  });

  test('updating from an old version keeps the phone’s own newer progress', async () => {
    const old = progress('Me', 'm1');
    g.server.snapshots.set('me', { data: old, enc: null });
    g.phone.set('ascend-synced-xp-refs', '["a"]');
    g.app.state = { ...old, letters: ['only on this phone'], habits: [...old.habits, { id: 'm2' }] };
    const s = await signIn('me'); s.stop();
    assert.equal(g.app.state.habits.length, 2);
    assert.deepEqual(g.app.state.letters, ['only on this phone']);
    assert.equal(g.server.snapshots.get('me').data.habits.length, 2);
  });

  test('normal use: the owner’s phone keeps its progress and uploads it', async () => {
    g.app.state = progress('Me', 'm1');
    let s = await signIn('me'); s.stop();
    // Even if something else got into the backup, the phone that owns its progress is never replaced.
    g.server.snapshots.set('me', { data: progress('Sample', 's1'), enc: null });
    s = await signIn('me'); s.stop();
    assert.equal(onScreen(), 'Me');
    assert.equal(cloudName('me'), 'Me');
  });

  test('switching accounts and back never mixes the two', async () => {
    g.server.snapshots.set('b', { data: progress('B', 'b1'), enc: null });
    g.app.state = progress('A', 'a1');
    let s = await signIn('a');
    await s.sync.flushSync(); await s.owner.releaseLocal('a'); s.sync.forgetSession(); s.stop();
    assert.equal(onScreen(), '');
    s = await signIn('b');
    assert.equal(onScreen(), 'B');
    await s.owner.releaseLocal('b'); s.sync.forgetSession(); s.stop();
    s = await signIn('a'); s.stop();
    assert.equal(onScreen(), 'A');
    assert.equal(cloudName('a'), 'A');
    assert.equal(cloudName('b'), 'B');
  });

  test('a passphrase-locked backup is never overwritten', async () => {
    g.server.mode = { kind: 'locked' };
    g.server.snapshots.set('me', { data: null, enc: { sealed: 1 } });
    g.app.state = progress('Sample', 's1');
    const s = await signIn('me'); s.stop();
    assert.equal(s.r, 'locked');
    assert.equal(g.server.uploads.length, 0);
    assert.equal(g.app.state.profile.onboarded, false, 'ready for the real backup once unlocked');
  });
});

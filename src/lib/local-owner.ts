// Which account the progress on this phone belongs to.
//
// Progress lives on the phone first (it works offline). Before this file, logging out left it in
// place, and the next account to sign in on the same phone had that progress uploaded into *their*
// account (and its unsynced XP mirrored to their rankings). Now:
//   * the local progress is tagged with the account it belongs to (OWNER_KEY),
//   * logging out moves the whole local state into a per-account stash on this phone and clears the
//     screen, so the next person sees nothing — and nothing device-only (promise, proof, photos,
//     letters, Break Bad Habits) is lost, because it is restored when that account signs in again,
//   * signing in as a different account than the one that owns the local progress stashes it first,
//   * sync never uploads unless the local progress belongs to the signed-in account (`ownsLocal`).
// Progress made before signing in at all (owner = none) is claimed by the account that signs in only if
// that account has no backup yet (a new account). If it has one, the account's own progress wins and
// what was on the phone is set aside: signing in must never replace someone's real progress with
// whatever happened to be on the device. Nothing is claimed until the backup has actually been read, so
// a bad connection can't make an existing account look new (src/lib/claim-core.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { claimAction, type Cloud } from '@/lib/claim-core';
import { removeTestData } from '@/lib/test-data';
import { useApp } from '@/store/app';

const OWNER_KEY = 'ascend-owner';
const STASH = (uid: string) => `ascend-stash:${uid}`;
/** XP refs already mirrored to the server, per account (was one list per phone). */
export const SYNCED_KEY = (uid: string) => `ascend-synced-xp-refs:${uid}`;
const LEGACY_SYNCED_KEY = 'ascend-synced-xp-refs';

let owner: string | null | undefined; // in-memory copy; undefined = not read yet

async function readOwner(): Promise<string | null> {
  if (owner === undefined) owner = (await AsyncStorage.getItem(OWNER_KEY).catch(() => null)) || null;
  return owner;
}
async function writeOwner(uid: string | null) {
  owner = uid;
  if (uid) await AsyncStorage.setItem(OWNER_KEY, uid); else await AsyncStorage.removeItem(OWNER_KEY);
}

/** True only when the progress on this phone belongs to `uid` (checked before every upload). */
export const ownsLocal = (uid: string) => owner === uid;

const hasProgress = () => { const s = useApp.getState(); return s.profile.onboarded || s.habits.length > 0; };

/** Everything the store saves, as plain data (no actions, no pending celebrations). */
function localState() {
  const { celebrations: _c, ...rest } = useApp.getState();
  return JSON.parse(JSON.stringify(rest, (_k, v) => (typeof v === 'function' ? undefined : v))) as Record<string, unknown>;
}

async function stash(uid: string) {
  if (hasProgress()) await AsyncStorage.setItem(STASH(uid), JSON.stringify(localState()));
}

async function unstash(uid: string): Promise<boolean> {
  const raw = await AsyncStorage.getItem(STASH(uid)).catch(() => null);
  if (!raw) return false;
  try {
    useApp.setState({ ...removeTestData(JSON.parse(raw) as object), celebrations: [] } as never);
  } catch {
    return false;
  }
  await AsyncStorage.removeItem(STASH(uid));
  return true;
}

/** Put progress that isn't any account's to one side on this phone, and clear the screen. */
async function setAside() {
  await AsyncStorage.setItem(STASH('signed-out'), JSON.stringify(localState()));
  useApp.getState().resetAll();
}

/**
 * Make sure the local progress belongs to `uid` before anything is restored or uploaded.
 * Runs once per sign-in (see restoreOnce in src/lib/sync.ts). `readCloud` reads the account's backup and
 * throws when it can't; then nothing is claimed, so nothing is uploaded until a later try succeeds.
 */
export async function claimLocal(uid: string, readCloud: () => Promise<Cloud>) {
  const cur = await readOwner();
  if (cur === uid && hasProgress()) return;
  if (cur) {
    // Someone else's progress is on screen: put it away for them, start clean for this account.
    // (Same account with an empty phone: check its backup again before anything new counts as its own.)
    if (cur !== uid) { await stash(cur); useApp.getState().resetAll(); }
    await writeOwner(null);
  }
  const cloud = await readCloud();
  // This account's own progress from an earlier session on this phone comes back first. If someone
  // also started fresh progress while logged out, that is kept aside on the phone, never mixed in
  // and never uploaded over the account's real progress.
  const saved = !!(await AsyncStorage.getItem(STASH(uid)).catch(() => null));
  const legacy = await AsyncStorage.getItem(LEGACY_SYNCED_KEY).catch(() => null);
  if (hasProgress()) {
    if (saved || claimAction(localState(), cloud, !!legacy) === 'setAside') await setAside();
    // The old per-phone "already synced" list only ever described this progress, so it moves with it.
    else if (legacy && !(await AsyncStorage.getItem(SYNCED_KEY(uid)))) await AsyncStorage.setItem(SYNCED_KEY(uid), legacy);
  }
  if (!hasProgress()) await unstash(uid);
  await AsyncStorage.removeItem(LEGACY_SYNCED_KEY).catch(() => {});
  await writeOwner(uid);
}

/**
 * Intentional log-out: keep this account's progress on the phone (stashed, so device-only records
 * survive), then clear the screen for whoever uses the phone next. Call only after the final sync.
 */
export async function releaseLocal(uid: string) {
  const mine = (await readOwner()) === uid;
  await writeOwner(null); // first: sync stops uploading immediately (ownsLocal is false)
  // Never claimed (the backup couldn't be read): it isn't known to be this account's, so don't file it as theirs.
  if (mine) await stash(uid);
  else if (hasProgress()) await setAside();
  useApp.getState().resetAll();
}

/** Account deleted: forget everything this phone kept for it. */
export async function forgetAccount(uid: string) {
  await writeOwner(null);
  await Promise.all([AsyncStorage.removeItem(STASH(uid)), AsyncStorage.removeItem(SYNCED_KEY(uid))]).catch(() => {});
}

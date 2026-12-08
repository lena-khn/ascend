// Decides what happens to progress already on this phone when an account signs in. Pure (no storage,
// no network) so every case is tested in tests/claim.test.ts; src/lib/local-owner.ts carries it out.

/** The account's cloud backup: none yet, readable here, or encrypted with a passphrase this phone lacks. */
export type Cloud = { kind: 'none' } | { kind: 'progress'; data: Record<string, unknown> } | { kind: 'locked' };

type Progress = { profile?: { joinedAt?: number }; habits?: { id: string }[]; xp?: { id?: string }[] };

/** Two copies of the same person's progress (one may be newer), as opposed to two separate starts. */
export function sameProgress(a: Progress, b: Progress): boolean {
  if (a.profile?.joinedAt && a.profile.joinedAt === b.profile?.joinedAt) return true;
  const ids = (p: Progress) => [...(p.habits ?? []).map((h) => `h:${h.id}`), ...(p.xp ?? []).filter((e) => e.id).map((e) => `x:${e.id}`)];
  const mine = new Set(ids(a));
  return ids(b).some((id) => mine.has(id));
}

/**
 * Progress that belongs to no account yet, and `cloud` is the backup of the account signing in.
 *  'claim'    it becomes this account's progress (and will be uploaded).
 *  'setAside' the account already has its own progress: that one wins, and this is kept apart on the phone.
 * `upgraded`: app versions before 26 Nov 2026 didn't record an owner. There, progress that was already
 * being synced from this phone is the account's own, including records that only exist on the phone.
 */
export function claimAction(local: Progress, cloud: Cloud, upgraded: boolean): 'claim' | 'setAside' {
  if (cloud.kind === 'none' || upgraded) return 'claim';
  if (cloud.kind === 'locked') return 'setAside';
  return sameProgress(local, cloud.data as Progress) ? 'claim' : 'setAside';
}

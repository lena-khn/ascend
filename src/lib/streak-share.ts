// Streaks in Community: when your overall streak reaches a milestone, your friends see it in the
// Community feed, and at 30 / 60 / 90 days you're told that you can now create community groups.
//
// Only the number of days is shared — never which habits, never anything from Break Bad Habits or
// Quit Counter. Nothing is posted while your profile is private. Each milestone is shared once per
// streak run (a new run can share it again), remembered per account on this phone.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';

import { addDays, dateKey } from '@/lib/dates';
import { online, postActivity, GROUP_TIERS } from '@/lib/social';
import { streak, useApp } from '@/store/app';

export const SHARED_STREAKS = [7, 30, 60, 90, 180, 365] as const;
const KEY = (uid: string) => `ascend-streak-shared:${uid}`;

/** Milestones reached in the current run that haven't been shared yet (pure, for tests). */
export function dueStreakShares(current: number, runStart: string, done: string[]) {
  return SHARED_STREAKS.filter((m) => current >= m && !done.includes(`${m}:${runStart}`));
}

async function check(uid: string) {
  const s = useApp.getState();
  const k = streak(s);
  if (k < SHARED_STREAKS[0]) return;
  const start = addDays(dateKey(), -(k - 1)); // first day of this run (close enough to tell runs apart)
  const done: string[] = JSON.parse((await AsyncStorage.getItem(KEY(uid)).catch(() => null)) ?? '[]');
  const due = dueStreakShares(k, start, done);
  if (!due.length) return;
  // Share only the highest new milestone, so a restored phone doesn't post six times at once.
  const top = due[due.length - 1];
  if (!s.profile.privateProfile && online()) {
    const ok = await postActivity('streak', `Hit a ${top}-day streak. ${top >= 90 ? 'Unstoppable.' : top >= 30 ? 'Consistency pays.' : 'One week strong.'}`, { days: top }).then(() => true, () => false);
    if (!ok) return; // try again next time instead of marking it shared
  }
  const tier = GROUP_TIERS.find((t) => t.days === top);
  if (tier) {
    s.notify({ key: `group-unlock:${top}:${start}`, cat: 'community', title: `${top}-day streak: groups unlocked`, body: `You can now own up to ${tier.groups} community group${tier.groups === 1 ? '' : 's'}. Start one for people with your goals.`, href: '/server/new' });
  }
  await AsyncStorage.setItem(KEY(uid), JSON.stringify([...done, ...due.map((m) => `${m}:${start}`)].slice(-50)));
}

/** Mounted once in the root layout while signed in: checks after habit changes. */
export function useStreakShare(uid: string | null) {
  const completions = useApp((s) => s.completions);
  useEffect(() => {
    if (!uid) return;
    const t = setTimeout(() => { check(uid).catch(() => {}); }, 2500); // after the completion settles and syncs
    return () => clearTimeout(t);
  }, [uid, completions]);
}

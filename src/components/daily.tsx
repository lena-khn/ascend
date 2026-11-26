import { promiseStatus } from '@/components/transformation';
import { addDays, dateKey, weekday } from '@/lib/dates';
import { weekStart } from '@/lib/habits';
import { useApp } from '@/store/app';

/** Which week is up for review today: this week on Sat/Sun, last week on Monday. Null otherwise. */
export function reviewWeek(today = dateKey()) {
  const wd = weekday(today);
  if (wd === 6 || wd === 0) return weekStart(today);
  if (wd === 1) return addDays(weekStart(today), -7);
  return null;
}

/** Priorities chosen in the most recent review that covers this week. */
export function currentPriorities(reviews: { week: string; priorities: string[] }[], today = dateKey()) {
  const thisWeek = weekStart(today);
  const r = [...reviews].filter((x) => x.week === addDays(thisWeek, -7) || (x.week === thisWeek && weekday(today) === 0)).sort((a, b) => b.week.localeCompare(a.week))[0];
  return r?.priorities.filter(Boolean) ?? [];
}

type Item = { key: string; title: string; meta?: string; href: string; done: boolean };

/**
 * What needs the person today besides habits: the check-in for this part of the day, a weekly review
 * that's ready, a promise to renew. Never a prompt to start something new (that lives in Journey).
 */
export function dailyItems(s: Pick<ReturnType<typeof useApp.getState>, 'promises' | 'daily' | 'reviews' | 'habits'>, today = dateKey()): Item[] {
  const hour = new Date().getHours();
  const st = promiseStatus(s.promises.at(-1));
  const d = s.daily[today] ?? {};
  const rw = reviewWeek(today);
  const evening = hour >= 17;
  return [
    ...(st?.renew ? [{ key: 'renew', title: 'Renew your promise', href: '/promise', done: false }] : []),
    ...(!evening && s.habits.length ? [{ key: 'morning', title: 'Morning check-in', meta: '20 sec', href: '/daily-checkin?when=morning', done: !!d.morning }] : []),
    ...(evening && s.habits.length ? [{ key: 'evening', title: 'Evening check-in', meta: '30 sec', href: '/daily-checkin?when=evening', done: !!d.evening }] : []),
    ...(rw && !s.reviews.some((r) => r.week === rw) && s.habits.length > 0 ? [{ key: 'review', title: 'Weekly review', meta: 'Ready', href: `/review?week=${rw}`, done: false }] : []),
  ];
}

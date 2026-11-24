import { addDays, dateKey, fromKey, weekday } from '@/lib/dates';
import type { Habit } from '@/store/app';

// The habit engine: pure functions that turn the raw history (completions, skips, pauses,
// freezes) into statuses, streaks and rates. Rules, in plain words:
//  - Only scheduled days can be missed. Rest days, skipped days, paused days and days
//    before the habit existed are neutral: they never break a streak and never count.
//  - Today is "pending" until the day is over, so an open habit never breaks a streak early.
//  - A streak freeze (or a recovered day) keeps the streak alive but doesn't add to it.
//  - Weekly habits ("3 times a week") count streaks in weeks that hit the target.

export type HabitHistory = {
  completions: Record<string, string[]>;
  skipped?: Record<string, string[]>;
  paused?: string[]; // whole-app pause days (illness, travel…)
  recovered?: string[]; // whole days recovered with a comeback mission
  frozen?: Record<string, string[]>; // habitId -> days covered by a streak freeze
};

export type DayStatus = 'done' | 'frozen' | 'missed' | 'pending' | 'rest' | 'skipped' | 'paused' | 'future' | 'inactive';

export const MILESTONES = [3, 7, 14, 21, 30, 60, 90, 180, 365] as const;
/** One-off bonus XP for reaching a streak milestone (once per streak run). */
export const MILESTONE_XP: Record<number, number> = { 3: 10, 7: 25, 14: 40, 21: 50, 30: 75, 60: 100, 90: 150, 180: 200, 365: 365 };
export const MILESTONE_SHORT: Record<number, string> = { 3: '3d', 7: '1w', 14: '2w', 21: '3w', 30: '1m', 60: '2m', 90: '3m', 180: '6m', 365: '1y' };
export const MILESTONE_NAME: Record<number, string> = { 3: 'Spark', 7: 'One week', 14: 'Two weeks', 21: 'Three weeks', 30: 'One month', 60: 'Two months', 90: 'Quarter year', 180: 'Half year', 365: 'Full year' };
/** Earn one freeze for every 7 days of streak on any habit; hold at most this many. */
export const FREEZE_EVERY = 7;
export const FREEZE_MAX = 2;
/** Habits created less than this long ago are recorded but earn no XP (stops create-and-tick farming). */
export const HABIT_MIN_AGE_MS = 10 * 60 * 1000;
/** Only this many habit check-ins earn XP per day; more can still be recorded. */
export const HABITS_WITH_XP_PER_DAY = 8;
/** Bonus for finishing every scheduled habit in a day (needs at least 2 scheduled). */
export const ALL_DONE_XP = 25;

export const isFlexible = (h: Pick<Habit, 'freq'>) => h.freq === 'weekly';
const created = new Map<number, string>();
export const createdKey = (h: Pick<Habit, 'createdAt'>) => {
  let k = created.get(h.createdAt);
  if (k === undefined) { k = dateKey(new Date(h.createdAt)); created.set(h.createdAt, k); }
  return k;
};

// State arrays are never mutated in place (every update makes a new array), so a Set built from
// one array can be reused until that array is replaced. This turns the O(n) `includes` scans in
// streak and calendar loops into O(1) lookups without rebuilding Sets on every call.
const EMPTY: ReadonlySet<string> = new Set();
const setCache = new WeakMap<readonly string[], ReadonlySet<string>>();
export function setOf(list: readonly string[] | undefined | null): ReadonlySet<string> {
  if (!list || list.length === 0) return EMPTY;
  let set = setCache.get(list);
  if (!set) { set = new Set(list); setCache.set(list, set); }
  return set;
}
export const isPausedOn = (h: Pick<Habit, 'pauses'>, date: string) => (h.pauses ?? []).some((p) => date >= p.from && (!p.to || date < p.to));
export const isPausedNow = (h: Pick<Habit, 'pauses'>) => (h.pauses ?? []).some((p) => !p.to);
export const isArchived = (h: Pick<Habit, 'archivedAt'>) => !!h.archivedAt;
const archivedOn = (h: Pick<Habit, 'archivedAt'>, date: string) => !!h.archivedAt && date >= h.archivedAt;

/** Whether the habit exists and is running on that date (not before creation, paused or archived). */
export function isActiveOn(h: Habit, date: string) {
  return date >= createdKey(h) && !isPausedOn(h, date) && !archivedOn(h, date);
}

/** Fixed-day habits planned on a date. Weekly (flexible) habits are never "planned" on a specific day. */
export function plannedOn(h: Habit, date: string) {
  return !isFlexible(h) && h.days.includes(weekday(date)) && isActiveOn(h, date);
}

/** Pre-built lookups so long history scans stay fast. */
function sets(h: Habit, s: HabitHistory) {
  return {
    done: setOf(s.completions[h.id]),
    skipped: setOf(s.skipped?.[h.id]),
    paused: setOf(s.paused),
    frozen: setOf(s.frozen?.[h.id]),
    recovered: setOf(s.recovered),
  };
}
type Sets = ReturnType<typeof sets>;

function status(h: Habit, x: Sets, date: string, today: string): DayStatus {
  if (x.done.has(date)) return 'done';
  if (date > today) return 'future';
  if (date < createdKey(h) || archivedOn(h, date)) return 'inactive';
  if (isPausedOn(h, date) || x.paused.has(date)) return 'paused';
  if (isFlexible(h)) return date === today ? 'pending' : 'rest';
  if (!h.days.includes(weekday(date))) return 'rest';
  if (x.skipped.has(date)) return 'skipped';
  if (x.frozen.has(date) || x.recovered.has(date)) return 'frozen';
  return date === today ? 'pending' : 'missed';
}

export function statusOn(h: Habit, s: HabitHistory, date: string, today = dateKey()): DayStatus {
  return status(h, sets(h, s), date, today);
}

/** Status for many days at once (oldest first). */
export function statuses(h: Habit, s: HabitHistory, days: string[], today = dateKey()): DayStatus[] {
  const x = sets(h, s);
  return days.map((d) => status(h, x, d, today));
}

// ---- Weeks (Monday start) ---------------------------------------------------------------
export function weekStart(date: string) {
  const wd = weekday(date);
  return addDays(date, -((wd + 6) % 7));
}
export const target = (h: Habit) => Math.max(1, Math.min(7, h.perWeek ?? 3));
export function doneInWeek(h: Habit, s: HabitHistory, date: string) {
  const start = weekStart(date);
  const done = setOf(s.completions[h.id]);
  let n = 0;
  for (let i = 0; i < 7; i++) if (done.has(addDays(start, i))) n++;
  return n;
}

// ---- Streaks -------------------------------------------------------------------------
export type Streak = { count: number; start: string | null; unit: 'day' | 'week' };

/** Current streak, ending today (or the last scheduled day if today is still open). */
export function streakOf(h: Habit, s: HabitHistory, today = dateKey()): Streak {
  if (isFlexible(h)) return weekStreak(h, s, today);
  const x = sets(h, s);
  const first = createdKey(h);
  let n = 0;
  let start: string | null = null;
  for (let d = today; d >= first; d = addDays(d, -1)) {
    const st = status(h, x, d, today);
    if (st === 'missed') break;
    if (st === 'done') { n++; start = d; }
  }
  return { count: n, start, unit: 'day' };
}

function weekStreak(h: Habit, s: HabitHistory, today: string): Streak {
  const goal = target(h);
  const first = weekStart(createdKey(h));
  let n = 0;
  let start: string | null = null;
  for (let w = weekStart(today); w >= first; w = addDays(w, -7)) {
    const got = doneInWeek(h, s, w);
    if (got >= goal) { n++; start = w; continue; }
    if (w === weekStart(today)) continue; // this week isn't over yet
    const days = Array.from({ length: 7 }, (_, i) => addDays(w, i));
    const paused = setOf(s.paused);
    if (days.every((d) => !isActiveOn(h, d) || paused.has(d))) continue; // paused all week
    if ((s.frozen?.[h.id] ?? []).some((d) => d >= w && d <= addDays(w, 6))) continue;
    break;
  }
  return { count: n, start, unit: 'week' };
}

/** Best-ever streak. Also respects the stored best, so edits to the schedule never lower it. */
export function bestStreakOf(h: Habit, s: HabitHistory, today = dateKey()): number {
  let best = 0;
  if (isFlexible(h)) {
    const goal = target(h);
    let run = 0;
    for (let w = weekStart(createdKey(h)); w <= weekStart(today); w = addDays(w, 7)) {
      if (doneInWeek(h, s, w) >= goal) { run++; best = Math.max(best, run); } else if (w !== weekStart(today)) run = 0;
    }
  } else {
    const x = sets(h, s);
    let run = 0;
    for (let d = createdKey(h); d <= today; d = addDays(d, 1)) {
      const st = status(h, x, d, today);
      if (st === 'done') { run++; best = Math.max(best, run); } else if (st === 'missed') run = 0;
    }
  }
  return Math.max(best, h.bestStreak ?? 0);
}

export const nextMilestone = (n: number) => MILESTONES.find((m) => m > n) ?? null;
export const prevMilestone = (n: number) => [...MILESTONES].reverse().find((m) => m <= n) ?? 0;

// ---- Rates ---------------------------------------------------------------------------
/** Completion rate over the last `days` days. Only scheduled days count; today counts only once done. */
export function rateOf(h: Habit, s: HabitHistory, days: number, today = dateKey()) {
  if (isFlexible(h)) {
    const from = addDays(today, -(days - 1));
    const start = [createdKey(h), from].sort()[1];
    const span = Math.max(1, Math.round((fromKey(today).getTime() - fromKey(start).getTime()) / 86_400_000) + 1);
    const done = (s.completions[h.id] ?? []).filter((d) => d >= start && d <= today).length;
    const planned = Math.max(1, Math.round((target(h) * span) / 7));
    return { done, planned, pct: Math.min(100, Math.round((done / planned) * 100)) };
  }
  const list = Array.from({ length: days }, (_, i) => addDays(today, i - (days - 1)));
  const st = statuses(h, s, list, today);
  const done = st.filter((x) => x === 'done').length;
  const planned = done + st.filter((x) => x === 'missed' || x === 'frozen').length;
  return { done, planned, pct: planned ? Math.round((done / planned) * 100) : 0 };
}

/** Weekly completion rate for the last `weeks` weeks (oldest first) — the "am I improving?" line. */
export function weeklyTrend(h: Habit, s: HabitHistory, weeks = 12, today = dateKey()) {
  const thisWeek = weekStart(today);
  return Array.from({ length: weeks }, (_, i) => {
    const w = addDays(thisWeek, -7 * (weeks - 1 - i));
    const end = [addDays(w, 6), today].sort()[0];
    if (w > today || end < createdKey(h)) return { week: w, pct: null as number | null };
    if (isFlexible(h)) return { week: w, pct: Math.min(100, Math.round((doneInWeek(h, s, w) / target(h)) * 100)) };
    const days = Array.from({ length: 7 }, (_, j) => addDays(w, j)).filter((d) => d <= today);
    const st = statuses(h, s, days, today);
    const done = st.filter((x) => x === 'done').length;
    const planned = done + st.filter((x) => x === 'missed' || x === 'frozen').length;
    return { week: w, pct: planned ? Math.round((done / planned) * 100) : null };
  });
}

export const totalDone = (h: Habit, s: HabitHistory) => (s.completions[h.id] ?? []).length;

// ---- Comeback & freezes ----------------------------------------------------------------
/** Most recent missed scheduled day in the last 3 days that a freeze could cover (only if it broke a streak). */
export function freezableDay(h: Habit, s: HabitHistory, today = dateKey()): string | null {
  if (isFlexible(h)) return null;
  for (let i = 1; i <= 3; i++) {
    const d = addDays(today, -i);
    const st = statusOn(h, s, d, today);
    if (st === 'done') return null; // already kept going after it
    if (st === 'missed') return streakOf(h, s, addDays(d, -1)).count > 0 ? d : null;
  }
  return null;
}

/** A habit that had a run going but slipped recently: time for a gentle fresh start, never a guilt trip. */
export function needsFreshStart(h: Habit, s: HabitHistory, today = dateKey()) {
  if (isFlexible(h) || totalDone(h, s) === 0) return false;
  const st = statuses(h, s, Array.from({ length: 10 }, (_, i) => addDays(today, -10 + i)), today).filter((x) => x === 'done' || x === 'missed');
  return st.length >= 2 && st[st.length - 1] === 'missed' && st[st.length - 2] === 'missed';
}

export function scheduleLabel(h: Habit) {
  if (isFlexible(h)) return `${target(h)}× a week`;
  if (h.days.length === 7) return 'Every day';
  if (h.days.length === 5 && [1, 2, 3, 4, 5].every((d) => h.days.includes(d))) return 'Weekdays';
  if (h.days.length === 2 && h.days.includes(0) && h.days.includes(6)) return 'Weekends';
  return [...h.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(' ');
}

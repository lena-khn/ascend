// One-off clean-up. On 25 Nov 2026 a local design test filled the web app with a made-up profile, and
// the sign-in bug fixed in src/lib/claim-core.ts let it be saved into a real account. This removes
// exactly that data and keeps everything the person did themselves. It does nothing for anyone else.
//
// How the two are told apart:
//   * made-up habits have the ids h1, h2 and h3 (real ids are long and random), and h3 has a title
//     nobody would type. Without that title, nothing at all is touched.
//   * made-up ticks have no time. The app has always saved a time with every real tick.
import { addDays, dateKey, fromKey } from '@/lib/dates';
import { bestStreakOf, isFlexible, plannedOn } from '@/lib/habits';
import { RANKS, xpForLevel } from '@/lib/xp';
import type { Habit, XpEvent } from '@/store/app';

const TEST_TITLE = 'Make a promise to your future self and keep a very long habit title';
const TEST_IDS = ['h1', 'h2', 'h3'];

type Saved = {
  habits: Habit[]; completions: Record<string, string[]>; completedAt: Record<string, number>; habitLogs: Record<string, { at: number }>;
  xp: XpEvent[]; achievements: Record<string, number>; bestStreak: number; routines: { habitIds: string[] }[];
  skipped: Record<string, string[]>; frozen: Record<string, string[]>; freezeBank: number; freezeLog: string[];
  recovered: string[]; paused: string[]; inbox: { key: string }[];
};

export function removeTestData<T extends object>(state: T): T {
  const s = state as T & Partial<Saved>;
  if (!s.habits?.some((h) => h.id === 'h3' && h.title === TEST_TITLE)) return state;
  const completions = s.completions ?? {};
  const real = (id: string, d: string) => !!s.completedAt?.[`${id}:${d}`] || !!s.habitLogs?.[`${id}:${d}`];
  const madeUpTicks = TEST_IDS.some((id) => (completions[id] ?? []).some((d) => !real(id, d)));
  const madeUpXp = (e: XpEvent) => e.id === 'x1' && !e.ref;
  if (!madeUpTicks && !s.xp?.some(madeUpXp)) return state; // already cleaned

  // Ticks: only the real ones stay. A made-up habit without any goes away; one the person ticked stays
  // with those days, as if it had been created on the first of them.
  const ticks = { ...completions };
  const firstReal: Record<string, string> = {};
  for (const id of TEST_IDS) {
    const kept = (ticks[id] ?? []).filter((d) => real(id, d)).sort();
    if (kept.length) { ticks[id] = kept; firstReal[id] = kept[0]; } else delete ticks[id];
  }
  const gone = (id: string) => TEST_IDS.includes(id) && !firstReal[id];
  const habits = s.habits.filter((h) => !gone(h.id)).map((h) => {
    if (!firstReal[h.id]) return h;
    const clean: Habit = { ...h, createdAt: fromKey(firstReal[h.id]).getTime() };
    delete clean.bestStreak; // counted again from the real days
    if (h.title === TEST_TITLE) clean.archivedAt ??= dateKey(); // keep the days, not the nonsense on today's list
    return clean;
  });
  const only = (m?: Record<string, string[]>) => Object.fromEntries(Object.entries(m ?? {}).filter(([id]) => !TEST_IDS.includes(id)));

  // XP: drop the made-up 50 and streak bonuses for runs that began before the first real day.
  const xp = (s.xp ?? []).filter((e) => {
    if (madeUpXp(e)) return false;
    const m = /^streak:(h[123]):w?\d+:(.+)$/.exec(e.ref ?? '');
    return !m || (!!firstReal[m[1]] && m[2] >= firstReal[m[1]]);
  });
  const freezeLog = (s.freezeLog ?? []).filter((r) => !TEST_IDS.includes(r.split(':')[0]));

  const next = { ...s, habits, completions: ticks, xp, skipped: only(s.skipped), frozen: only(s.frozen), freezeLog,
    freezeBank: Math.max(0, (s.freezeBank ?? 0) - ((s.freezeLog?.length ?? 0) - freezeLog.length)),
    routines: (s.routines ?? []).map((r) => ({ ...r, habitIds: r.habitIds.filter((id) => !gone(id)) })) };

  // Best streak and the achievements that depend on ticks or XP: earned again from what's left.
  const today = dateKey();
  const active = (d: string) => !!s.recovered?.includes(d) || !!s.paused?.includes(d)
    || habits.some((h) => plannedOn(h, d) && ticks[h.id]?.includes(d) && !next.skipped[h.id]?.includes(d));
  const days = Object.values(ticks).flat().sort();
  let best = 0;
  if (days.length) for (let d = days[0], run = 0; d <= today; d = addDays(d, 1)) { run = active(d) ? run + 1 : 0; best = Math.max(best, run); }
  const habitBest = Math.max(0, ...habits.filter((h) => !isFlexible(h)).map((h) => bestStreakOf(h, next, today)));
  const total = xp.reduce((a, e) => a + e.amount, 0);
  const rankXp = (id: string) => RANKS.find((r) => r.id === id)!.min;
  const earned: Record<string, boolean> = {
    'first-step': days.length > 0, 'three-days': best >= 3, 'week-strong': best >= 7, 'month-strong': best >= 30, 'back-on-it': habitBest >= 3,
    'habit-30': Object.values(ticks).some((x) => x.length >= 30), 'habit-100': days.length >= 100,
    'first-level': total >= xpForLevel(2), rookie: total >= rankXp('rookie') && best >= 3, grinder: total >= rankXp('grinder') && best >= 7,
    ...Object.fromEntries([3, 7, 14, 21, 30, 60, 90, 180, 365].map((n) => [`streak-${n}`, habitBest >= n])),
  };
  const achievements = Object.fromEntries(Object.entries(s.achievements ?? {}).filter(([id]) => earned[id] !== false));
  const inbox = (s.inbox ?? []).filter((n) => !/^streak:h[123]:/.test(n.key) && !(n.key.startsWith('ach:') && earned[n.key.slice(4)] === false));
  return { ...next, bestStreak: best, achievements, inbox } as T;
}

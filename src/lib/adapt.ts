import { addDays, dateKey, daysBetween, lastDays } from '@/lib/dates';
import { dayStats, isDone, isScheduled, isSkipped, type Habit } from '@/store/app';

// The adaptive plan. Everything here is computed from the user's real history and only
// suggests changes; nothing changes the plan without the user tapping "Accept".

type S = Parameters<typeof dayStats>[0] & {
  habits: Habit[];
  comebackStart: string | null;
  adaptDismissed: string[];
  assessment: { minutes: number } | null;
};

/** Days in a row (before today) with missions planned but none done, not recovered or paused. */
export function missedRun(s: S): number {
  let n = 0;
  let d = addDays(dateKey(), -1);
  for (let i = 0; i < 60; i++) {
    const st = dayStats(s, d);
    if (st.paused) { d = addDays(d, -1); continue; }
    if (st.planned === 0) { d = addDays(d, -1); continue; }
    if (st.done > 0 || st.recovered) break;
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** Comeback day 1–3 when returning after 3+ missed days; null otherwise. */
export function comebackDay(s: S): number | null {
  if (!s.comebackStart) return null;
  const day = daysBetween(s.comebackStart, dateKey()) + 1;
  return day >= 1 && day <= 3 ? day : null;
}

/** Today's missions: ordered, capped to what fits (3–5), smaller during a comeback. */
export function todaysMissions(s: S) {
  const today = dateKey();
  const all = s.habits
    .filter((h) => isScheduled(h, today) && !isSkipped(s, h.id, today))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.time.localeCompare(b.time));
  const cb = comebackDay(s);
  // Comeback: start with the easiest missions, 1 → 2 → 3.
  const ordered = cb ? [...all].sort((a, b) => ({ easy: 0, medium: 1, hard: 2 })[a.difficulty] - ({ easy: 0, medium: 1, hard: 2 })[b.difficulty]) : all;
  const budget = s.assessment?.minutes ?? 45;
  let cap = cb ?? 5;
  if (!cb) {
    let used = 0;
    let fit = 0;
    for (const h of ordered) {
      const m = h.useShort ? 10 : h.minutes ?? 10;
      if (fit >= 3 && used + m > budget * 1.25) break;
      used += m;
      fit++;
    }
    cap = Math.max(3, Math.min(5, fit));
  }
  const main = ordered.slice(0, cap);
  // Anything already done today stays visible in the main list.
  const extra = ordered.slice(cap).filter((h) => !isDone(s, h.id, today));
  const doneExtra = ordered.slice(cap).filter((h) => isDone(s, h.id, today));
  return { main: [...main, ...doneExtra], more: extra, comeback: cb };
}

export type Suggestion = { key: string; habitId: string; kind: 'level-up' | 'simplify'; title: string; body: string };

/** Coach suggestions from the last 14 days. One per mission at most, never more than 2 shown. */
export function suggestions(s: S): Suggestion[] {
  const days = lastDays(14).slice(0, -1);
  const week = Math.floor(Date.now() / (7 * 86_400_000));
  const out: Suggestion[] = [];
  for (const h of s.habits.filter((x) => x.mission)) {
    const sched = days.filter((d) => isScheduled(h, d) && !isSkipped(s, h.id, d) && new Date(d + 'T23:59:59').getTime() >= h.createdAt);
    if (sched.length < 5) continue;
    const rate = sched.filter((d) => isDone(s, h.id, d)).length / sched.length;
    if (rate >= 0.85 && h.level !== 'advanced') {
      const key = `${h.id}:up:${week}`;
      if (!s.adaptDismissed.includes(key)) out.push({ key, habitId: h.id, kind: 'level-up', title: `Ready for more: ${h.title}`, body: `You’ve done it ${Math.round(rate * 100)}% of the time for two weeks. Step up to the next level?` });
    } else if (rate <= 0.4 && !h.useShort) {
      const key = `${h.id}:short:${week}`;
      if (!s.adaptDismissed.includes(key)) out.push({ key, habitId: h.id, kind: 'simplify', title: `Make it easier: ${h.title}`, body: `Done ${Math.round(rate * 100)}% of the time lately. Switch to the short version for a week and build back up?` });
    }
  }
  return out.slice(0, 2);
}

export const NEXT_LEVEL = { beginner: 'intermediate', intermediate: 'advanced', advanced: 'advanced' } as const;

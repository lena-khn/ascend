import { addDays } from './dates.ts';
import { levelFromXp } from './xp.ts';
import type { Habit } from '@/store/app';

// The Home "Next step": one sentence recommending what to do now, picked by plain rules from the
// player's real data. There is no AI coach behind this (no backend for one exists yet); every line
// states a true fact and is never shown when no rule applies.

export type NextStep = { key: string; line: string; href?: string };

type In = {
  /** Total XP so far. */
  total: number;
  streak: number;
  /** Guided comeback day 1–3, or null. */
  comeback: number | null;
  /** The most recent missed day that can still be recovered, or null. */
  missed: string | null;
  today: string;
  doneToday: number;
  /** Today's open items, in the order Home shows them (the featured quest first). */
  open: Pick<Habit, 'id' | 'title'>[];
  /** What the featured quest pays now (0 when there is none). */
  nextXp: number;
  paused: boolean;
  /** No check-in yet ever: the first-quest hint is already on screen. */
  firstEver: boolean;
};

export function nextStep(x: In): NextStep | null {
  if (x.paused || x.firstEver) return null;
  const first = x.open[0];
  if (x.comeback) {
    return { key: 'comeback', line: x.doneToday > 0 ? `Day ${x.comeback} back, and it already counts. Keep it light.` : `Day ${x.comeback} back. One easy quest is a win.` };
  }
  if (x.missed) {
    const when = x.missed === addDays(x.today, -1) ? 'Yesterday' : 'Two days ago';
    return { key: 'recover', line: `${when} slipped. A 5-minute comeback mission restores it.`, href: `/recover?date=${x.missed}` };
  }
  if (!first) return null;
  const lv = levelFromXp(x.total);
  if (x.nextXp > 0 && x.nextXp >= lv.toNext) return { key: 'level', line: `${first.title} takes you to level ${lv.level + 1}.` };
  if (x.streak > 0 && x.doneToday === 0) return { key: 'streak', line: `One quest keeps your ${x.streak}-day streak going.` };
  if (x.open.length === 1 && x.doneToday > 0) return { key: 'last', line: `One left. ${first.title} closes the day.` };
  return null;
}

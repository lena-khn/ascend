import { bossById, type Boss } from '@/data/bosses';
import { addDays, dateKey, daysBetween } from '@/lib/dates';
import { dayStats, type Habit, type XpEvent } from '@/store/app';

export type BossRun = { start: string; stage: number; wonAt?: number };

type S = Parameters<typeof dayStats>[0] & {
  habits: Habit[];
  xp: XpEvent[];
  workouts: { date: string }[];
  focus: { date: string; minutes: number }[];
  completedAt: Record<string, number>;
};

/** Did the real action for this boss happen on this day? Checked against the user's history. */
function hit(b: Boss, s: S, d: string): boolean {
  switch (b.check) {
    case 'missions': return dayStats(s, d).done > 0;
    case 'workout': return s.workouts.some((w) => w.date === d);
    case 'focus': return s.focus.filter((f) => f.date === d).reduce((a, f) => a + f.minutes, 0) >= 25;
    case 'reading': return s.xp.some((e) => e.date === d && (e.source === 'reading' || e.ref?.startsWith('book:') || (e.ref?.startsWith('habit:') && s.habits.find((h) => h.id === e.ref!.split(':')[1])?.mission === 'read')));
    case 'morning': return Object.entries(s.completedAt).some(([k, t]) => k.endsWith(`:${d}`) && new Date(t).getHours() < 10);
    case 'manual': return false;
  }
}

/** Progress of a running boss fight: days won so far, days left, stage, and whether it's beaten. */
export function bossProgress(id: string, run: BossRun, s: S) {
  const b = bossById(id)!;
  const today = dateKey();
  const elapsed = Math.min(b.days, daysBetween(run.start, today) + 1);
  const days = Array.from({ length: elapsed }, (_, i) => addDays(run.start, i));
  const won = b.check === 'manual' ? run.stage : days.filter((d) => hit(b, s, d)).length;
  const bookDone = b.id === 'first-book' && s.xp.some((e) => e.ref?.startsWith('book:') && e.date >= run.start);
  const beaten = b.check === 'manual' ? run.stage >= b.target : b.id === 'first-book' ? bookDone : won >= b.target;
  const pct = Math.min(1, beaten ? 1 : won / b.target);
  const stage = b.check === 'manual' ? Math.min(run.stage, b.stages.length - 1) : Math.min(b.stages.length - 1, Math.floor(pct * b.stages.length));
  const todayDone = b.check !== 'manual' && hit(b, s, today);
  const left = Math.max(0, b.days - elapsed);
  const expired = !beaten && left === 0 && elapsed >= b.days;
  return { boss: b, won, pct, hp: 1 - pct, stage, beaten, todayDone, day: elapsed, left, expired };
}

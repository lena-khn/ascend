import { useMemo } from 'react';

import { RING_DAYS, type RingDay } from '@/components/year-ring';
import { addDays, dateKey } from '@/lib/dates';
import { dayStats, streak, useApp } from '@/store/app';

const N = RING_DAYS;

/**
 * The last 365 days from the real records (plus what's scheduled for the next few days), for the
 * streak wheel. Recomputed only when the history itself changes, never while the wheel turns.
 */
export function useYear(ahead = 3) {
  const habits = useApp((x) => x.habits);
  const completions = useApp((x) => x.completions);
  const recovered = useApp((x) => x.recovered);
  const paused = useApp((x) => x.paused);
  const skipped = useApp((x) => x.skipped);
  const bestStreak = useApp((x) => x.bestStreak);
  const today = dateKey();
  return useMemo(() => {
    const s = { habits, completions, recovered, paused, skipped };
    const days: RingDay[] = Array.from({ length: N }, (_, i) => {
      const date = addDays(today, i - (N - 1));
      const st = dayStats(s, date);
      return { date, planned: st.planned, done: st.done, perfect: st.planned > 0 && st.done >= st.planned, active: st.done > 0 || st.recovered, inStreak: false };
    });
    // Mark runs of active days (rest days without a check-in don't break a run).
    let best = 0;
    let run = 0;
    for (const d of days) {
      if (d.active) { run++; best = Math.max(best, run); } else if (d.planned > 0 && d.date !== today) run = 0;
    }
    for (let i = N - 1, on = true; i >= 0; i--) { if (days[i].active) days[i].inStreak = on; else if (days[i].planned > 0 && days[i].date !== today) on = false; }
    for (let i = 0; i < N; i++) if (days[i].active && ((i > 0 && days[i - 1].active) || (i < N - 1 && days[i + 1].active))) days[i].inStreak = true;
    const planned = days.reduce((a, d) => a + d.planned, 0);
    const done = days.reduce((a, d) => a + Math.min(d.done, d.planned || d.done), 0);
    // Upcoming days: only what is really scheduled (nothing is done yet, so nothing is faked).
    const upcoming = Array.from({ length: ahead }, (_, i) => {
      const date = addDays(today, i + 1);
      return { date, planned: dayStats(s, date).planned };
    });
    return {
      days,
      upcoming,
      perfect: days.filter((d) => d.perfect).length,
      active: days.filter((d) => d.active).length,
      rate: planned ? Math.round((done / planned) * 100) : 0,
      best: Math.max(best, bestStreak),
      current: streak(s),
    };
  }, [habits, completions, recovered, paused, skipped, bestStreak, today, ahead]);
}

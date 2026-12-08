// Premium Insights: patterns in the player's own record that the Free stats screens don't show.
// Pure functions over local data (no network, no guesses): every number is a count of real
// scheduled and completed habits. Kept free of React so it can be unit-tested.
import { addDays, dateKey, fromKey } from '@/lib/dates';
import { isArchived, rateOf } from '@/lib/habits';
import { dayStats, type Habit } from '@/store/app';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

type Src = Parameters<typeof dayStats>[0] & { habits: Habit[]; completions: Record<string, string[]> };

export type DeepInsights = {
  /** Enough history to say anything (at least 14 scheduled habit-days in the window). */
  ready: boolean;
  /** Completion % by weekday over the last 12 weeks (index 0 = Sunday); null = nothing scheduled. */
  weekdays: (number | null)[];
  best: { day: string; pct: number } | null;
  weakest: { day: string; pct: number } | null;
  /** Weekly completion % for the last 12 weeks, oldest first (null = nothing scheduled that week). */
  weeks: (number | null)[];
  last30: number | null;
  prev30: number | null;
  strongest: { title: string; pct: number } | null;
  slipping: { title: string; pct: number } | null;
};

const pct = (d: number, p: number) => (p ? Math.round((d / p) * 100) : null);

export function deepInsights(s: Src, today = dateKey()): DeepInsights {
  const wd = Array.from({ length: 7 }, () => ({ p: 0, d: 0 }));
  const wk = Array.from({ length: 12 }, () => ({ p: 0, d: 0 }));
  const a = { p: 0, d: 0 };
  const b = { p: 0, d: 0 };
  let total = 0;
  for (let i = 0; i < 84; i++) {
    const date = addDays(today, -i);
    const st = dayStats(s, date);
    if (!st.planned) continue;
    const done = Math.min(st.done, st.planned);
    total += st.planned;
    const w = wd[fromKey(date).getDay()];
    w.p += st.planned; w.d += done;
    const k = wk[11 - Math.floor(i / 7)];
    k.p += st.planned; k.d += done;
    if (i < 30) { a.p += st.planned; a.d += done; } else if (i < 60) { b.p += st.planned; b.d += done; }
  }
  const weekdays = wd.map((x) => pct(x.d, x.p));
  const ranked = weekdays.map((v, i) => ({ day: WEEKDAYS[i], pct: v })).filter((x): x is { day: (typeof WEEKDAYS)[number]; pct: number } => x.pct !== null && wd[WEEKDAYS.indexOf(x.day)].p >= 3);
  ranked.sort((x, y) => y.pct - x.pct);

  const rates = s.habits.filter((h) => !isArchived(h)).map((h) => ({ title: h.title, ...rateOf(h, s, 30, today) })).filter((r) => r.planned >= 4);
  rates.sort((x, y) => y.pct - x.pct);

  return {
    ready: total >= 14,
    weekdays,
    best: ranked[0] ?? null,
    weakest: ranked.length > 1 && ranked[ranked.length - 1].pct < ranked[0].pct ? ranked[ranked.length - 1] : null,
    weeks: wk.map((x) => pct(x.d, x.p)),
    last30: pct(a.d, a.p),
    prev30: pct(b.d, b.p),
    strongest: rates[0] ? { title: rates[0].title, pct: rates[0].pct } : null,
    slipping: rates.length > 1 && rates[rates.length - 1].pct < rates[0].pct ? { title: rates[rates.length - 1].title, pct: rates[rates.length - 1].pct } : null,
  };
}

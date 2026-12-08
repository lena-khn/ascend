import { MISSION_INFO } from '@/data/missions';
import { pathById, pathGains, pathLevel, pathOfHabit, pathXpOf, type PathId } from '@/data/paths';
import { dateKey, lastDays } from '@/lib/dates';
import { DAILY_XP_CAP } from '@/lib/xp';
import { xpOn, type Habit, type Tone, type XpEvent } from '@/store/app';

// The coach's own voice, built from what the player really did. Every line states a true fact from
// their data (never an invented one), and the tone they picked shapes how it is said. Healthy rules
// come first: late at night the coach only ever says "sleep", and it never asks for more after the
// daily plan is done once evening has come.

type S = {
  xp: XpEvent[];
  habits: Habit[];
  completions: Record<string, string[]>;
  workouts: { date: string }[];
  profile: { name: string; paths: string[]; sleep: string };
  prefs: { tone: Tone };
  comebackStart: string | null;
};

const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const pick = <T,>(list: T[], seed: number) => list[Math.abs(seed) % list.length];
const daySeed = (d = new Date()) => Math.floor(d.getTime() / 86_400_000);

/** Minutes since midnight for "HH:MM". */
const mins = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/**
 * Night: between midnight and 5:00, or within 90 minutes of the bedtime the player set. The coach then
 * protects sleep instead of asking for anything.
 */
export function isWindDown(s: Pick<S, 'profile'>, now = new Date()) {
  const h = now.getHours();
  if (h < 5) return true;
  const n = h * 60 + now.getMinutes();
  const bed = mins(s.profile.sleep || '23:00');
  const until = (bed - n + 1440) % 1440;
  return until <= 90 || h >= 23;
}

/** Today's per-path gains, biggest first, public paths only. */
function gainsToday(s: S) {
  return Object.entries(pathGains(s, dateKey())).filter(([p]) => !pathById(p as PathId).private).sort((a, b) => b[1] - a[1]) as [PathId, number][];
}

/** The path closest to its next level, if it is genuinely close (within 25% of the step). */
function nearestPathLevel(s: S) {
  const ids = [...new Set(s.habits.map((h) => pathOfHabit(h)))].filter((p) => !pathById(p).private);
  let best: { id: PathId; toNext: number; level: number; progress: number } | null = null;
  for (const id of ids) {
    const lv = pathLevel(pathXpOf(s, id));
    if (lv.max || lv.xp === 0) continue;
    if (lv.progress >= 0.75 && (!best || lv.progress > best.progress)) best = { id, toNext: lv.toNext, level: lv.level + 1, progress: lv.progress };
  }
  return best;
}

export type CoachLine = { eyebrow: string; line: string };

/**
 * One personal line for the end of the day (and the day-complete moment). Order of priority:
 * sleep at night → a skill about to level → what today trained → a weekly pattern → plain praise.
 */
export function coachLine(s: S, now = new Date()): CoachLine {
  const tone = s.prefs.tone;
  const seed = daySeed(now);
  const name = s.profile.name?.trim().split(/\s+/)[0];

  if (now.getHours() < 5) {
    return { eyebrow: 'Coach', line: pick({
      direct: ['It’s late. Sleep is part of the training. Close the app.', 'Done for today. Recovery happens in bed, not here.'],
      supportive: [`It’s late${name ? `, ${name}` : ''}. Rest now — tomorrow’s you will thank you.`, 'You’ve done enough today. Sleep well.'],
      calm: ['The day is over. Let it rest, and let yourself rest.', 'Quiet now. Sleep is how today’s work sticks.'],
    }[tone], seed) };
  }

  const near = nearestPathLevel(s);
  if (near) {
    const node = pathById(near.id).nodes.find((n) => n.level === near.level);
    const p = pathById(near.id).name;
    const fact = `${p} is ${near.toNext} XP from level ${near.level}${node ? ` — ${node.title}` : ''}.`;
    return { eyebrow: 'Coach', line: { direct: `${fact} One more good day.`, supportive: `${fact} You’re so close!`, calm: `${fact} It will come with the next few days.` }[tone] };
  }

  const gains = gainsToday(s);
  if (gains.length > 0) {
    const list = gains.slice(0, 2).map(([p, x]) => `${pathById(p).name} +${x}`).join(', ');
    return { eyebrow: 'Coach', line: { direct: `Today trained ${list}. That’s how a character is built.`, supportive: `Today you grew ${list}. Real progress!`, calm: `Today added ${list}. Small, real gains.` }[tone] };
  }

  const week = lastDays(7, dateKey(now));
  const workouts = s.workouts.filter((w) => week.includes(w.date)).length;
  if (workouts >= 2) {
    return { eyebrow: 'Coach', line: { direct: `${ord(workouts)} workout this week. Consistent.`, supportive: `That’s your ${ord(workouts)} workout this week — amazing!`, calm: `${workouts} workouts this week. A steady rhythm.` }[tone] };
  }

  return { eyebrow: 'Coach', line: pick({
    direct: ['You did what you said. That’s the whole game.', 'Day won. Rest, then repeat.'],
    supportive: ['You kept your word to yourself today. Be proud of that.', 'Another real day of progress. Well done!'],
    calm: ['A complete day. Let it settle.', 'You showed up. That is enough.'],
  }[tone], seed) };
}

// ---- Fresh missions ---------------------------------------------------------------------
// After the plan is finished, up to two optional short missions from the player's own paths: the
// ones they trained least this week, so it nudges balance rather than more of the same. They are
// ordinary to-dos (normal task XP rules and the daily cap apply), never affect a streak, and are not
// offered at night or once the daily XP cap is reached.

const SUGGEST: { mission: keyof typeof MISSION_INFO; path: PathId; light: boolean }[] = [ // light: under ~10 minutes
  { mission: 'steps', path: 'strength', light: true },
  { mission: 'workout', path: 'strength', light: false },
  { mission: 'read', path: 'intelligence', light: true },
  { mission: 'study', path: 'intelligence', light: false },
  { mission: 'focus', path: 'productivity', light: false },
  { mission: 'plan', path: 'discipline', light: true },
  { mission: 'breathe', path: 'resilience', light: true },
  { mission: 'social', path: 'confidence', light: true },
  { mission: 'groom', path: 'appearance', light: true },
  { mission: 'project', path: 'wealth', light: false },
];

export type FreshMission = { key: string; title: string; minutes: number; path: PathId };

export function freshMissions(s: S & { tasks: { title: string; date: string }[] }, now = new Date()): FreshMission[] {
  const today = dateKey(now);
  if (isWindDown(s, now) || xpOn(s, today) >= DAILY_XP_CAP) return [];
  const mine = new Set<PathId>([...s.habits.map((h) => pathOfHabit(h)), ...(s.profile.paths as PathId[])].filter((p) => !!SUGGEST.find((x) => x.path === p)));
  if (mine.size === 0) return [];
  const week = pathGains(s, lastDays(7, today)[0]);
  const trainedToday = new Set(Object.keys(pathGains(s, today)));
  const already = new Set(s.tasks.filter((t) => t.date === today).map((t) => t.title));
  // Only paths not trained today (balance, not more of the same), least-trained this week first.
  const order = [...mine].filter((p) => !trainedToday.has(p)).sort((a, b) => (week[a] ?? 0) - (week[b] ?? 0));
  const seed = daySeed(now);
  const out: FreshMission[] = [];
  for (const p of order) {
    const options = SUGGEST.filter((x) => x.path === p);
    if (!options.length) continue;
    const m = pick(options, seed);
    const info = MISSION_INFO[m.mission];
    if (!info || already.has(info.short.title)) continue;
    out.push({ key: m.mission, title: info.short.title, minutes: info.short.minutes, path: p });
    if (out.length === 2) break;
  }
  return out;
}

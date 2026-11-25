// Break Bad Habits — pure logic (tested in tests/break.test.ts).
//
// The user decides which of their own habits they want to change: nothing here assumes a habit is
// bad for everyone. Records are private to the device by default (see src/lib/sync.ts): they are
// only included in a cloud backup when that backup is end-to-end encrypted, never posted to feeds,
// never on leaderboards, and the XP labels sent to the server never name the habit.
//
// Honesty rules:
//  * A successful day is only counted when the user checks in for it (today, or yesterday once).
//    Days that were never recorded are "unknown", not successes, so hiding a setback earns nothing.
//  * Setbacks never erase history: successful days, best run, achievements and past XP all stay.
//  * Milestone XP is paid once per habit per milestone, ever, so restarting can't farm it.
import { addDays, daysBetween, weekday } from './dates.ts';

export type BreakGoal = 'stop' | 'reduce';
export type DayMark = 'clean' | 'setback';
export type BreakIcon = 'phoneoff' | 'moon' | 'wallet' | 'ban' | 'clock' | 'heart' | 'bolt' | 'brain' | 'flame' | 'shield';

export type BadHabit = {
  id: string;
  title: string;
  preset?: string;
  icon: BreakIcon;
  goal: BreakGoal;
  limit?: string; // for 'reduce': the user's own limit, e.g. "30 minutes a day"
  why?: string;
  replacements: string[];
  startDate: string;
  createdAt: number;
  archivedAt?: string;
};

export type TriggerInfo = { place?: string; emotions: string[]; people?: string; before?: string };

export type UrgeLog = {
  id: string;
  habitId: string;
  at: number;
  date: string;
  kind: 'urge' | 'setback';
  intensity?: number; // 1–5
  trigger: TriggerInfo;
  replacement?: string;
  minutes?: number;
  outcome?: 'resisted' | 'gave_in';
  feelingAfter?: number; // 1–5
  note?: string;
};

export type BreakChallenge = {
  id: string;
  habitId: string;
  title: string;
  days: number;
  startDate: string;
  template?: string;
  attempts: { start: string; end: string; clean: number }[]; // earlier attempts, kept as history
  completedAt?: number;
  sharedEventId?: string;
};

export type BreakState = {
  habits: BadHabit[];
  marks: Record<string, Record<string, DayMark>>; // habitId -> date -> mark
  logs: UrgeLog[]; // newest first
  challenges: BreakChallenge[];
};

export const EMPTY_BREAKS: BreakState = { habits: [], marks: {}, logs: [], challenges: [] };

// ---- Presets ------------------------------------------------------------------------------
export type Preset = { id: string; title: string; icon: BreakIcon; goal: BreakGoal; limit?: string; replacements: string[]; environment: string[]; note?: string };

export const PRESETS: Preset[] = [
  { id: 'scrolling', title: 'Excessive social media scrolling', icon: 'phoneoff', goal: 'reduce', limit: '30 minutes a day',
    replacements: ['Read 10 pages', 'Take a 10-minute walk', 'Complete a short mission', 'Message a friend instead'],
    environment: ['Move social apps off your home screen', 'Log out after each session so opening takes effort', 'Turn off non-essential notifications', 'Set a daily app limit in your phone settings'] },
  { id: 'gaming', title: 'Excessive gaming', icon: 'bolt', goal: 'reduce', limit: '1 hour on weekdays',
    replacements: ['Go for a short walk', 'Do a 10-minute workout', 'Practise a skill for 15 minutes', 'Call a friend'],
    environment: ['Decide your gaming window before you start', 'Set an alarm for the end of your session', 'Unplug the console after your session', 'Keep games off your work device'] },
  { id: 'procrastination', title: 'Procrastination', icon: 'clock', goal: 'reduce', limit: 'Start my most important task before noon',
    replacements: ['Do the first 2 minutes of the task', 'Start a 10-minute focus timer', 'Write down the next tiny step', 'Tidy your desk for 3 minutes, then start'],
    environment: ['Keep only one task open on your screen', 'Put your phone in another room while working', 'Plan tomorrow’s first task tonight', 'Work in a place you only use for focus'] },
  { id: 'phone', title: 'Unnecessary phone usage', icon: 'phoneoff', goal: 'reduce', limit: 'Fewer pick-ups than yesterday',
    replacements: ['Take 5 slow breaths', 'Look out of a window for a minute', 'Drink a glass of water', 'Write one thought in a notebook'],
    environment: ['Switch your screen to grayscale', 'Keep your phone out of reach during meals', 'Use a real alarm clock', 'Turn on Do Not Disturb during focus time'] },
  { id: 'latenight', title: 'Late-night screen time', icon: 'moon', goal: 'stop', limit: 'No screens after 22:30',
    replacements: ['Read a paper book', 'Stretch for 5 minutes', 'Write tomorrow’s top 3 priorities', 'Listen to calm music with the lights low'],
    environment: ['Charge your phone outside the bedroom', 'Set a screen curfew alarm', 'Turn on night mode in the evening', 'Keep a book on your pillow'] },
  { id: 'spending', title: 'Impulsive spending', icon: 'wallet', goal: 'reduce', limit: 'Wait 24 hours before non-essential buys',
    replacements: ['Add it to a wish list and wait 24 hours', 'Look at your savings goal', 'Take a 10-minute walk', 'Ask yourself: do I need this, or do I want the feeling?'],
    environment: ['Remove saved cards from shopping apps', 'Unsubscribe from sale emails', 'Delete shopping apps you open out of boredom', 'Shop with a written list'] },
  { id: 'eating', title: 'Unhealthy eating patterns', icon: 'heart', goal: 'reduce', limit: 'Eat at planned times',
    replacements: ['Drink a glass of water first', 'Eat a snack you planned earlier', 'Take a short walk', 'Wait 10 minutes and check if you are really hungry'],
    environment: ['Keep trigger foods out of sight', 'Plan meals for the day ahead', 'Eat at a table, not in front of a screen', 'Keep fruit or a healthy snack ready'] },
  { id: 'smoking', title: 'Smoking or other dependencies', icon: 'ban', goal: 'stop',
    replacements: ['Chew gum or sip cold water', 'Take 10 slow breaths', 'Walk for 5 minutes', 'Text or call someone who supports you'],
    environment: ['Remove lighters, ashtrays or supplies from home', 'Avoid the places you usually use for the first weeks', 'Tell someone you trust about your goal', 'Change the routine that usually comes before it'],
    note: 'For nicotine, alcohol or other dependencies, a doctor, pharmacist or local quit line can offer proven support. ASCEND supports you, but doesn’t replace them.' },
];
export const presetById = (id?: string) => PRESETS.find((p) => p.id === id);
export const GENERIC_REPLACEMENTS = ['Take a 10-minute walk', 'Take 10 slow breaths', 'Drink a glass of water', 'Do a short mission', 'Read for 10 minutes', 'Message a friend'];
export const GENERIC_ENVIRONMENT = ['Make the habit harder to start (add one extra step)', 'Remove the cue you notice most often', 'Plan what you will do at your trickiest time', 'Tell someone you trust about your goal'];

export const EMOTIONS = ['Bored', 'Stressed', 'Anxious', 'Tired', 'Lonely', 'Sad', 'Angry', 'Restless', 'Avoiding something', 'Celebrating'];
export const PLACES = ['Home', 'In bed', 'Work or school', 'Commute', 'Out with friends', 'Online'];
export const PEOPLE = ['Alone', 'Friends', 'Family', 'Partner', 'Colleagues'];
export const BEFORE = ['Picked up my phone', 'Finished work or school', 'Couldn’t sleep', 'Had an argument', 'Saw an ad or notification', 'Felt hungry'];

// ---- Days and runs ---------------------------------------------------------------------------
/** A habit may record today, or yesterday once ("forgot to check in"), never earlier than it was added. */
export function canMark(h: Pick<BadHabit, 'startDate'>, date: string, today: string) {
  const yesterday = addDays(today, -1);
  return (date === today || date === yesterday) && date >= h.startDate;
}

/** Consecutive successful days ending today (or yesterday, if today isn't recorded yet). */
export function currentRun(marks: Record<string, DayMark> = {}, today: string) {
  let day = marks[today] === 'clean' ? today : addDays(today, -1);
  if (marks[today] === 'setback') return 0;
  let n = 0;
  while (marks[day] === 'clean' && n < 3660) { n++; day = addDays(day, -1); }
  return n;
}

/** Longest run of consecutive successful days ever recorded. */
export function bestRun(marks: Record<string, DayMark> = {}) {
  const days = Object.keys(marks).filter((d) => marks[d] === 'clean').sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export const cleanDays = (marks: Record<string, DayMark> = {}) => Object.values(marks).filter((m) => m === 'clean').length;
export const setbackDays = (marks: Record<string, DayMark> = {}) => Object.values(marks).filter((m) => m === 'setback').length;
export const lastSetback = (marks: Record<string, DayMark> = {}) => Object.keys(marks).filter((d) => marks[d] === 'setback').sort().at(-1) ?? null;

/** Clean-day milestones and their one-time XP. */
export const CONTROL_MILESTONES: Record<number, number> = { 3: 10, 7: 30, 14: 50, 30: 100, 60: 150, 90: 200, 180: 300, 365: 500 };
export const MILESTONE_DAYS = Object.keys(CONTROL_MILESTONES).map(Number);
export const nextMilestone = (run: number) => MILESTONE_DAYS.find((m) => m > run) ?? null;

export const URGE_XP = 10;
export const URGE_XP_PER_DAY = 3;
export const COMEBACK_XP = 10;
export const challengeXp = (days: number) => Math.min(200, Math.round(days * 5));

// ---- Challenges ---------------------------------------------------------------------------
export type BreakTemplate = { id: string; title: string; days: number; preset?: string; detail: string };
export const BREAK_CHALLENGES: BreakTemplate[] = [
  { id: 'scroll-7', title: '7 Days Without Excessive Scrolling', days: 7, preset: 'scrolling', detail: 'Stay within your own scrolling limit for 7 days.' },
  { id: 'sleep-14', title: '14 Days of Better Sleep Habits', days: 14, preset: 'latenight', detail: 'Screens down at your chosen time for 14 nights.' },
  { id: 'procrastination-30', title: '30 Days of Less Procrastination', days: 30, preset: 'procrastination', detail: 'Start the important thing first, 30 days.' },
  { id: 'control-30', title: '30 Days of Better Self-Control', days: 30, detail: '30 days in control of the habit you chose.' },
];

/** Successful days recorded since the (re)start of a challenge. Setbacks don't erase progress. */
export function challengeProgress(c: Pick<BreakChallenge, 'startDate' | 'days'>, marks: Record<string, DayMark> = {}) {
  const done = Object.keys(marks).filter((d) => d >= c.startDate && marks[d] === 'clean').length;
  return { done: Math.min(done, c.days), total: c.days, complete: done >= c.days };
}

// ---- Triggers and patterns -------------------------------------------------------------------
export type TimeBucket = 'morning' | 'afternoon' | 'evening' | 'late night';
export function timeBucket(at: number): TimeBucket {
  const h = new Date(at).getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'late night';
}
const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

function top<T extends string>(items: T[]): { value: T; count: number } | null {
  const c = new Map<T, number>();
  for (const i of items) if (i) c.set(i, (c.get(i) ?? 0) + 1);
  let best: { value: T; count: number } | null = null;
  for (const [value, count] of c) if (!best || count > best.count) best = { value, count };
  return best;
}

export type Patterns = {
  total: number;
  time: { value: TimeBucket; count: number } | null;
  emotion: { value: string; count: number } | null;
  place: { value: string; count: number } | null;
  people: { value: string; count: number } | null;
  before: { value: string; count: number } | null;
  weekday: { value: string; count: number } | null;
  helped: { value: string; count: number } | null; // replacement that most often got the user through an urge
  resisted: number;
  urges: number;
  insights: string[];
};

/** What the records say, in plain words. Needs a few entries before it claims a pattern. */
export function patterns(logs: UrgeLog[]): Patterns {
  const time = top(logs.map((l) => timeBucket(l.at)));
  const emotion = top(logs.flatMap((l) => l.trigger.emotions));
  const place = top(logs.map((l) => l.trigger.place ?? '').filter(Boolean));
  const people = top(logs.map((l) => l.trigger.people ?? '').filter(Boolean));
  const before = top(logs.map((l) => l.trigger.before?.trim() ?? '').filter(Boolean));
  const wd = top(logs.map((l) => WEEKDAYS[weekday(l.date)]));
  const urges = logs.filter((l) => l.kind === 'urge');
  const resisted = urges.filter((l) => l.outcome === 'resisted');
  const helped = top(resisted.map((l) => l.replacement ?? '').filter(Boolean));
  const n = logs.length;
  const insights: string[] = [];
  const enough = (x: { count: number } | null, min = 2) => !!x && n >= 3 && x.count >= min;
  if (enough(time)) insights.push(`Most of your urges come in the ${time!.value} (${time!.count} of ${n}).`);
  if (enough(emotion)) insights.push(`Feeling ${emotion!.value.toLowerCase()} comes up most often (${emotion!.count} times).`);
  if (enough(place)) insights.push(`It happens most at: ${place!.value.toLowerCase()} (${place!.count} times).`);
  if (enough(people)) insights.push(`Usually when you’re with: ${people!.value.toLowerCase()} (${people!.count} times).`);
  if (enough(before)) insights.push(`Often right after: “${before!.value}” (${before!.count} times).`);
  if (n >= 5 && wd && wd.count / n >= 0.4) insights.push(`${wd.value} are your trickiest day (${wd.count} of ${n}).`);
  if (helped && helped.count >= 2) insights.push(`“${helped.value}” got you through an urge ${helped.count} times. It works for you.`);
  if (urges.length >= 3) insights.push(`You handled ${resisted.length} of ${urges.length} urges with the urge tool.`);
  return { total: n, time, emotion, place, people, before, weekday: wd, helped, resisted: resisted.length, urges: urges.length, insights };
}

// ---- Plan ---------------------------------------------------------------------------------
export type CoachPlan = { phase: 'start' | 'comeback' | 'building' | 'strong'; focus: string; steps: string[]; environment: string[]; replacements: string[]; adjust: string | null };

const EMOTION_SWAP: Record<string, string> = {
  Bored: 'Keep a “boredom list” of 3 quick things you enjoy and pick one',
  Stressed: 'Take 10 slow breaths, then a 5-minute walk',
  Anxious: 'Breathe in for 4, out for 6, five times',
  Tired: 'Go to bed 30 minutes earlier tonight',
  Lonely: 'Message one friend or family member',
  Sad: 'Write down what you feel in two sentences, then step outside',
  Angry: 'Move for 5 minutes before doing anything else',
  Restless: 'Do 20 squats or a quick stretch',
  'Avoiding something': 'Do just the first 2 minutes of what you are avoiding',
  Celebrating: 'Celebrate with something that adds to your day, like a walk or a call',
};

/** Replacement ideas, best first: what has actually worked for this user, then their own list, then the preset. */
export function rankedReplacements(h: BadHabit, logs: UrgeLog[]) {
  const worked = new Map<string, number>();
  for (const l of logs) if (l.habitId === h.id && l.outcome === 'resisted' && l.replacement) worked.set(l.replacement, (worked.get(l.replacement) ?? 0) + 1);
  const proven = [...worked.entries()].sort((a, b) => b[1] - a[1]).map(([r]) => r);
  const pool = [...proven, ...h.replacements, ...(presetById(h.preset)?.replacements ?? []), ...GENERIC_REPLACEMENTS];
  return pool.filter((r, i) => r.trim() && pool.indexOf(r) === i).slice(0, 6);
}

/** A small, personal plan for today that adapts to progress and to the patterns in the records. */
export function coachPlan(h: BadHabit, st: BreakState, today: string): CoachPlan {
  const marks = st.marks[h.id] ?? {};
  const logs = st.logs.filter((l) => l.habitId === h.id);
  const run = currentRun(marks, today);
  const total = cleanDays(marks);
  const last = lastSetback(marks);
  const pat = patterns(logs);
  const reps = rankedReplacements(h, logs);
  const env = [...(presetById(h.preset)?.environment ?? []), ...GENERIC_ENVIRONMENT];
  const recentSetbacks = Object.keys(marks).filter((d) => marks[d] === 'setback' && daysBetween(d, today) < 7).length;
  const phase: CoachPlan['phase'] = last && daysBetween(last, today) <= 2 ? 'comeback' : total === 0 ? 'start' : run >= 7 ? 'strong' : 'building';
  const when = pat.time && pat.time.count >= 2 ? ` in the ${pat.time.value}` : '';
  const steps: string[] = [];
  if (phase === 'comeback') steps.push('Today is just one day. Aim for the smallest win: get through the next urge with “I’m having an urge”.');
  if (phase === 'start') steps.push('Notice, don’t judge: when the urge shows up today, open “I’m having an urge” and follow the steps.');
  steps.push(`When the urge comes${when}, do “${reps[0]}” for 10 minutes instead.`);
  if (pat.emotion && pat.emotion.count >= 2 && EMOTION_SWAP[pat.emotion.value]) steps.push(`You often feel ${pat.emotion.value.toLowerCase()} first. Try: ${EMOTION_SWAP[pat.emotion.value]}.`);
  if (h.goal === 'reduce' && h.limit) steps.push(`Keep it within the limit you chose: ${h.limit}.`);
  steps.push('Before bed, check in honestly: in control today, or a setback. Both are useful.');
  const day = Math.abs(daysBetween('2020-01-01', today));
  const environment = [env[day % env.length], env[(day + 1) % env.length]].filter((e, i, a) => a.indexOf(e) === i);
  let adjust: string | null = null;
  if (recentSetbacks >= 3) adjust = h.goal === 'stop'
    ? 'Three setbacks this week tells us the step is too big, not that you are. Consider switching to “reduce” with a limit you can keep, then tighten it later.'
    : 'Three setbacks this week: make your limit a little easier for 7 days. Small wins build the strength for bigger ones.';
  else if (run >= 14) adjust = `${run} days in control. If it feels steady, raise the bar a little or start a longer challenge.`;
  else if (run >= 7) adjust = 'A full week in control. Keep the same plan — it’s working.';
  const focus = phase === 'comeback' ? 'Comeback day: small and steady.'
    : phase === 'start' ? 'Day one: learn your triggers.'
    : phase === 'strong' ? `Strong run: ${run} days. Protect it at your trickiest time.`
    : `Building: ${run} day${run === 1 ? '' : 's'} in a row, ${total} in total.`;
  return { phase, focus, steps: steps.slice(0, 4), environment, replacements: reps, adjust };
}

/** What the app says after a setback: never shaming, always a next step. */
export function setbackMessage(h: BadHabit, st: BreakState, log: Pick<UrgeLog, 'trigger'>, today: string) {
  const marks = st.marks[h.id] ?? {};
  const total = cleanDays(marks);
  const best = bestRun(marks);
  const reps = rankedReplacements(h, st.logs);
  const lines: string[] = [];
  lines.push(total > 0
    ? `This doesn’t erase anything. Your ${total} successful day${total === 1 ? '' : 's'} and your best run of ${best} still count.`
    : 'Recording this honestly is a real step. Now you know more about the habit than you did yesterday.');
  const why = log.trigger.emotions[0] ? `feeling ${log.trigger.emotions[0].toLowerCase()}` : log.trigger.before ? `“${log.trigger.before}”` : log.trigger.place ? `being ${log.trigger.place.toLowerCase()}` : null;
  if (why) lines.push(`The trigger this time looks like ${why}. Next time that happens, try “${reps[0]}” first.`);
  else lines.push(`Next time, try “${reps[0]}” first — even 5 minutes helps the urge pass.`);
  const env = presetById(h.preset)?.environment[0] ?? GENERIC_ENVIRONMENT[1];
  lines.push(`One change for today: ${env.charAt(0).toLowerCase()}${env.slice(1)}.`);
  const ch = st.challenges.find((c) => c.habitId === h.id && !c.completedAt);
  const progress = ch ? challengeProgress(ch, marks) : null;
  return {
    lines,
    nextStep: ch && progress
      ? `Your challenge “${ch.title}” keeps its ${progress.done} day${progress.done === 1 ? '' : 's'}. Continue it, or restart it fresh — your choice.`
      : 'The rest of today is still a chance to practise. Tomorrow is a fresh day — check in and keep going.',
  };
}

/** The single most useful thing to do now across all habits, for the hub. */
export function nextAction(st: BreakState, today: string, hour: number): { text: string; habitId?: string; kind: 'checkin' | 'plan' | 'add' } {
  const live = st.habits.filter((h) => !h.archivedAt);
  if (!live.length) return { text: 'Name one habit you want to change. Start with just one.', kind: 'add' };
  const open = live.filter((h) => !st.marks[h.id]?.[today]);
  const yesterday = addDays(today, -1);
  const missed = live.find((h) => h.startDate <= yesterday && !st.marks[h.id]?.[yesterday]);
  if (missed && hour < 18) return { text: `How did yesterday go with “${missed.title}”? Record it honestly.`, habitId: missed.id, kind: 'checkin' };
  if (open.length && hour >= 18) return { text: `Check in for today: “${open[0].title}”.`, habitId: open[0].id, kind: 'checkin' };
  const h = open[0] ?? live[0];
  const plan = coachPlan(h, st, today);
  return { text: plan.steps[plan.phase === 'comeback' || plan.phase === 'start' ? 1 : 0] ?? plan.focus, habitId: h.id, kind: 'plan' };
}

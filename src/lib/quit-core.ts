// Quit Counter — pure logic (tested in tests/break.test.ts). Part of Break Bad Habits.
//
// Time rules:
//  * A timer stores one thing: the moment it started, as UTC epoch milliseconds. Everything shown
//    (days : hours : minutes : seconds, milestones, money) is worked out from that and "now", so it
//    is right after a restart of the app, in any time zone, and if the phone clock jumps (a clock set
//    before the start simply shows zero instead of a negative time).
//
// Honesty and anti-farming rules:
//  * A milestone is recorded once per timer, ever. After a setback the badge stays; reaching the same
//    milestone again in a new period is shown, but never recorded, notified or paid twice.
//  * XP is paid once per category per standard milestone (ref `quit:<code>:<hours>`), so deleting and
//    re-creating a timer, or running several of the same kind, can't farm it. Custom milestones get a
//    badge and a celebration, no XP (anyone could add one an hour from now).
//  * Time before a timer was tracked in the app earns badges but no XP: backdating the start date
//    shows the milestones you already reached, without paying for them.
//
// Privacy: XP labels and refs never name what someone is quitting. Lock-screen text is generic by
// default. Nothing here is ever posted to Community or used for rankings.
//
// Safety: ASCEND is not a doctor or a treatment service, and this file makes no health claims.
import { addDays, dateKey, fromKey, weekday } from './dates.ts';
import type { TriggerInfo, UrgeLog } from './break-core.ts';

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export type QuitCategory = 'alcohol' | 'vaping' | 'cigarettes' | 'nicotine' | 'drugs' | 'social' | 'gaming' | 'spending' | 'custom';
export type QuitGoal = 'quit' | 'reduce';
export type QuitIcon = 'droplet' | 'ban' | 'shield' | 'phoneoff' | 'bolt' | 'wallet' | 'target';
export type Money = { amount: number; per: 'day' | 'week' | 'month'; currency: string };
export type Usage = { amount: number; per: 'day' | 'week'; unit: string };
export type QuitLimit = { amount: number; unit: string; per: 'day' | 'week' };
export type QuitPeriod = { start: number; end: number };
/** A craving (urge tool) or a setback, in the same shape Break Bad Habits uses, so patterns() works on it. */
export type QuitLog = UrgeLog & { restarted?: boolean };
export type QuitNote = { id: string; at: number; text: string; mood?: number };
export type QuitPlan = { reasons: string; triggers: string[]; strategies: string[]; alternatives: string[]; supporter: string };

export type QuitTimer = {
  id: string;
  category: QuitCategory;
  title: string;
  goal: QuitGoal;
  limit?: QuitLimit; // reduce goals: the user's own limit
  startedAt: number; // UTC epoch ms
  createdAt: number;
  /** Milestones whose moment is before this earn a badge but no XP (time not tracked in the app). */
  xpFrom: number;
  archivedAt?: number;
  money?: Money; // what the user used to spend
  usage?: Usage; // how much they used before (optional, e.g. cigarettes a day)
  periods: QuitPeriod[]; // earlier periods, oldest first
  milestones: Record<string, number>; // hours -> when it was first reached (once, ever)
  seen: number[]; // milestones already celebrated on screen
  customMilestones: number[]; // hours
  logs: QuitLog[]; // newest first
  uses: { at: number; amount: number }[]; // reduce goals: what the user logged
  notes: QuitNote[]; // newest first
  plan: QuitPlan;
  safetyAck?: number; // when the user confirmed they read the safety advice
};

export type QuitNotif = {
  on: boolean;
  milestones: boolean;
  morning: boolean;
  morningTime: string;
  progress: boolean;
  progressTime: string;
  evening: boolean; // evening reflection
  eveningTime: string;
  cravings: boolean;
  cravingTimes: string[]; // the user's tricky times, HH:mm
  followUps: boolean; // a gentle check-in the morning after a setback the user recorded
  frequency: 'daily' | 'often' | 'weekly';
  quietStart: string;
  quietEnd: string;
  pausedUntil: number | null;
  privateText: boolean; // lock-screen text never says what you're quitting
};

export type QuitState = { timers: QuitTimer[]; notif: QuitNotif; cloud: boolean };

export const DEFAULT_QUIT_NOTIF: QuitNotif = {
  on: true, milestones: true,
  morning: true, morningTime: '08:00',
  progress: false, progressTime: '13:00',
  evening: false, eveningTime: '21:00',
  cravings: false, cravingTimes: [],
  followUps: true,
  frequency: 'daily',
  quietStart: '22:30', quietEnd: '07:00',
  pausedUntil: null,
  privateText: true,
};
export const EMPTY_QUIT: QuitState = { timers: [], notif: DEFAULT_QUIT_NOTIF, cloud: true };

// ---- Categories ------------------------------------------------------------------------------
export type Safety = { level: 'urgent' | 'support'; text: string };
export type CategoryInfo = {
  id: QuitCategory;
  code: string; // short code for XP refs, never the name
  title: string;
  icon: QuitIcon;
  unit: string; // default usage unit
  limitHint: string;
  triggers: string[];
  strategies: string[];
  alternatives: string[];
  safety?: Safety;
};

const NICOTINE_HELP: Safety = { level: 'support', text: 'Nicotine dependence is hard to beat alone. A doctor, pharmacist or local quit line can offer proven support, such as nicotine replacement. ASCEND supports you, but it isn’t a medical or treatment service.' };

export const QUIT_CATEGORIES: CategoryInfo[] = [
  { id: 'alcohol', code: 'c1', title: 'Alcohol', icon: 'droplet', unit: 'drinks', limitHint: 'e.g. 2 drinks, only on weekends',
    triggers: ['After work', 'Social events', 'Stress', 'Weekends', 'Being alone in the evening'],
    strategies: ['Plan an alcohol-free drink for events', 'Have an answer ready: “I’m not drinking tonight”', 'Eat before going out', 'Leave early if it gets hard'],
    alternatives: ['Sparkling water with lime', 'A short walk', 'Call or text someone', 'Make a proper meal', 'Go to bed early'],
    safety: { level: 'urgent', text: 'If you drink heavily or every day, stopping suddenly can be dangerous: alcohol withdrawal can cause serious problems, including seizures. Talk to a doctor before you stop, and get urgent medical help if you feel very shaky, confused, see or hear things that aren’t there, or have a fit. ASCEND is not a doctor or a treatment service.' } },
  { id: 'vaping', code: 'c2', title: 'Vaping', icon: 'ban', unit: 'sessions', limitHint: 'e.g. 5 sessions a day',
    triggers: ['Waking up', 'Breaks at work or school', 'Coffee', 'Stress', 'Boredom'],
    strategies: ['Remove the vape and refills from your bag and home', 'Change the routine around your breaks', 'Tell friends you’re quitting'],
    alternatives: ['Chew gum', 'Sip cold water', '10 slow breaths', 'Walk for 5 minutes', 'Keep your hands busy'],
    safety: NICOTINE_HELP },
  { id: 'cigarettes', code: 'c3', title: 'Cigarettes', icon: 'ban', unit: 'cigarettes', limitHint: 'e.g. 5 cigarettes a day',
    triggers: ['Coffee', 'After meals', 'Drinking alcohol', 'Stress', 'Other smokers around'],
    strategies: ['Throw away lighters and ashtrays', 'Avoid places you usually smoke for the first weeks', 'Change what you do right after meals'],
    alternatives: ['Chew gum', 'Brush your teeth', '10 slow breaths', 'Walk for 5 minutes', 'Drink a glass of water'],
    safety: NICOTINE_HELP },
  { id: 'nicotine', code: 'c4', title: 'Nicotine (pouches, snus)', icon: 'ban', unit: 'pouches', limitHint: 'e.g. 4 pouches a day',
    triggers: ['Waking up', 'Concentrating', 'Stress', 'After meals'],
    strategies: ['Don’t keep a spare tin at home or in the car', 'Use sugar-free gum as a placeholder', 'Tell someone you trust'],
    alternatives: ['Sugar-free gum', 'Sunflower seeds', 'Cold water', 'Walk for 5 minutes'],
    safety: NICOTINE_HELP },
  { id: 'drugs', code: 'c5', title: 'Recreational drugs', icon: 'shield', unit: 'times', limitHint: 'e.g. not on weekdays',
    triggers: ['Parties', 'Certain friends', 'Weekends', 'Stress', 'Feeling low'],
    strategies: ['Delete contacts you buy from', 'Plan sober weekend activities', 'Have an exit plan for parties', 'Tell someone you trust'],
    alternatives: ['Call a friend who supports you', 'Exercise', 'Go somewhere public', 'Listen to music'],
    safety: { level: 'urgent', text: 'If you use regularly, stopping some substances suddenly can be dangerous. Speak to a doctor or a local drug service before you stop, and call your local emergency number if you feel unwell. ASCEND is not a doctor or a treatment service.' } },
  { id: 'social', code: 'c6', title: 'Excessive social media', icon: 'phoneoff', unit: 'minutes', limitHint: 'e.g. 30 minutes a day',
    triggers: ['In bed', 'Boredom', 'Avoiding work', 'Notifications'],
    strategies: ['Move apps off your home screen', 'Log out after each session', 'Charge your phone outside the bedroom'],
    alternatives: ['Read 10 pages', 'Take a 10-minute walk', 'Message a friend directly', 'Write down one thought'] },
  { id: 'gaming', code: 'c7', title: 'Excessive gaming', icon: 'bolt', unit: 'hours', limitHint: 'e.g. 1 hour on weekdays',
    triggers: ['After school or work', 'Late at night', 'Friends online', 'Stress'],
    strategies: ['Decide your end time before you start', 'Unplug the console after a session', 'Keep games off your work device'],
    alternatives: ['Go for a short walk', 'Do a 10-minute workout', 'Call a friend', 'Practise a skill'] },
  { id: 'spending', code: 'c8', title: 'Compulsive spending', icon: 'wallet', unit: 'purchases', limitHint: 'e.g. no non-essential buys on weekdays',
    triggers: ['Sales emails', 'Feeling low', 'Late-night browsing', 'Payday'],
    strategies: ['Remove saved cards from shopping apps', 'Unsubscribe from sale emails', 'Wait 24 hours before any non-essential buy'],
    alternatives: ['Add it to a wish list and wait', 'Look at your savings goal', 'Take a walk'],
    safety: { level: 'support', text: 'If spending has left you with money worries, a free debt-advice service can help you make a plan. ASCEND supports you, but it isn’t a financial or treatment service.' } },
  { id: 'custom', code: 'c9', title: 'Something else', icon: 'target', unit: 'times', limitHint: 'e.g. once a week',
    triggers: ['Boredom', 'Stress', 'Late at night', 'Certain places'],
    strategies: ['Make it harder to start (add an extra step)', 'Remove the cue you notice most often', 'Tell someone you trust'],
    alternatives: ['Take a 10-minute walk', 'Take 10 slow breaths', 'Drink a glass of water', 'Message a friend'] },
];
export const categoryInfo = (id: QuitCategory) => QUIT_CATEGORIES.find((c) => c.id === id) ?? QUIT_CATEGORIES[QUIT_CATEGORIES.length - 1];
export const isNicotine = (c: QuitCategory) => c === 'vaping' || c === 'cigarettes' || c === 'nicotine';

// ---- Time ----------------------------------------------------------------------------------
export type Parts = { ms: number; days: number; hours: number; minutes: number; seconds: number };
/** Time between two instants, never negative (a phone clock set before the start shows zero). */
export function parts(from: number, now: number): Parts {
  const ms = Math.max(0, now - from);
  return { ms, days: Math.floor(ms / DAY), hours: Math.floor(ms / HOUR) % 24, minutes: Math.floor(ms / 60_000) % 60, seconds: Math.floor(ms / 1000) % 60 };
}
export const pad2 = (n: number) => String(n).padStart(2, '0');

/** "12 days", "5 hours", "1 day 3 hours". Short and human. */
export function humanDuration(ms: number) {
  const d = Math.floor(ms / DAY);
  const h = Math.floor(ms / HOUR) % 24;
  const m = Math.floor(ms / 60_000) % 60;
  if (d >= 1) return `${d} day${d === 1 ? '' : 's'}${d < 3 && h ? ` ${h} hour${h === 1 ? '' : 's'}` : ''}`;
  if (h >= 1) return `${h} hour${h === 1 ? '' : 's'}`;
  return `${m} minute${m === 1 ? '' : 's'}`;
}

/** Every period including the current one, as [start, end]. */
export function allPeriods(t: QuitTimer, now: number): QuitPeriod[] {
  return [...t.periods, { start: t.startedAt, end: Math.max(t.startedAt, now) }];
}
export const longestMs = (t: QuitTimer, now: number) => Math.max(...allPeriods(t, now).map((p) => p.end - p.start));
export const totalFreeMs = (t: QuitTimer, now: number) => allPeriods(t, now).reduce((a, p) => a + (p.end - p.start), 0);

// ---- Milestones ------------------------------------------------------------------------------
export const QUIT_MILESTONES: { hours: number; xp: number }[] = [
  { hours: 24, xp: 10 }, { hours: 72, xp: 15 }, { hours: 168, xp: 25 }, { hours: 336, xp: 35 }, { hours: 720, xp: 50 },
  { hours: 1440, xp: 75 }, { hours: 2160, xp: 100 }, { hours: 4320, xp: 125 }, { hours: 8760, xp: 150 },
];
const STANDARD = new Set(QUIT_MILESTONES.map((m) => m.hours));
export const MAX_CUSTOM_HOURS = 50 * 8760;

export function milestoneLabel(hours: number) {
  if (hours % 8760 === 0) return hours === 8760 ? '1 year' : `${hours / 8760} years`;
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`;
  const d = hours / 24;
  return Number.isInteger(d) ? `${d} days` : `${d.toFixed(1)} days`;
}
export const milestoneXp = (hours: number) => QUIT_MILESTONES.find((m) => m.hours === hours)?.xp ?? 0;
export const isStandard = (hours: number) => STANDARD.has(hours);

export function allMilestones(t: Pick<QuitTimer, 'customMilestones'>) {
  return [...new Set([...QUIT_MILESTONES.map((m) => m.hours), ...t.customMilestones.filter((h) => h > 0 && h <= MAX_CUSTOM_HOURS)])].sort((a, b) => a - b);
}

/** XP ref for a milestone: never names the category (only a short code). */
export const quitXpRef = (t: Pick<QuitTimer, 'category'>, hours: number) => `quit:${categoryInfo(t.category).code}:${hours}`;

/** Milestones reached in the current period that were never recorded for this timer. */
export function dueMilestones(t: QuitTimer, now: number) {
  if (t.archivedAt) return [];
  const elapsed = Math.max(0, now - t.startedAt);
  return allMilestones(t)
    .filter((h) => h * HOUR <= elapsed && t.milestones[String(h)] === undefined)
    .map((h) => {
      const at = t.startedAt + h * HOUR;
      return { hours: h, at, xp: isStandard(h) && at >= t.xpFrom ? milestoneXp(h) : 0, ref: quitXpRef(t, h) };
    });
}

/** Where the current period is between two milestones (for the ring). */
export function progress(t: QuitTimer, now: number) {
  const elapsedH = Math.max(0, now - t.startedAt) / HOUR;
  const list = allMilestones(t);
  const next = list.find((h) => h > elapsedH) ?? null;
  const prev = [...list].reverse().find((h) => h <= elapsedH) ?? 0;
  const fraction = next ? (elapsedH - prev) / (next - prev) : 1;
  return { prev, next, fraction: Math.max(0, Math.min(1, fraction)), remainingMs: next ? next * HOUR - (now - t.startedAt) : 0 };
}

// ---- Money and usage -------------------------------------------------------------------------
export const perDay = (x: { amount: number; per: 'day' | 'week' | 'month' }) => (x.per === 'day' ? x.amount : x.per === 'week' ? x.amount / 7 : (x.amount * 12) / 365);

/** An estimate from what the user said they used to spend, over all their free time. */
export function moneySaved(t: QuitTimer, now: number) {
  if (!t.money || !(t.money.amount > 0) || t.goal !== 'quit') return null;
  return Math.floor(perDay(t.money) * (totalFreeMs(t, now) / DAY) * 100) / 100;
}
export function usageAvoided(t: QuitTimer, now: number) {
  if (!t.usage || !(t.usage.amount > 0) || t.goal !== 'quit') return null;
  return Math.floor(perDay(t.usage) * (totalFreeMs(t, now) / DAY));
}
export function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: amount >= 100 ? 0 : 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** Reduce goals: how much was logged in the limit's window (today, or the last 7 days). */
export function usedInWindow(t: QuitTimer, now: number) {
  if (!t.limit) return 0;
  const today = dateKey(new Date(now));
  const from = t.limit.per === 'day' ? today : addDays(today, -6);
  return t.uses.filter((u) => dateKey(new Date(u.at)) >= from && u.at <= now).reduce((a, u) => a + u.amount, 0);
}

// ---- Changes (pure: the store applies them) ----------------------------------------------------
/** Move the start. Never into the future, never before an earlier period ended. Backdating earns no XP for the past. */
export function editStart(t: QuitTimer, start: number, now: number): QuitTimer {
  const floor = t.periods.at(-1)?.end ?? -Infinity;
  const s = Math.max(floor, Math.min(now, Math.round(start)));
  if (!Number.isFinite(s)) return t;
  return { ...t, startedAt: s, xpFrom: s < t.startedAt ? Math.max(t.xpFrom, now) : t.xpFrom };
}

/**
 * Record a setback. `restart`: the current period ends at `at` and a new one starts there. Badges,
 * XP and earlier periods all stay. Without restart it's only recorded.
 */
export function applySetback(t: QuitTimer, log: QuitLog, restart: boolean, now: number): QuitTimer {
  const at = Math.max(t.startedAt, Math.min(now, log.at));
  const entry: QuitLog = { ...log, at, kind: 'setback', restarted: restart };
  if (!restart) return { ...t, logs: [entry, ...t.logs] };
  return { ...t, logs: [entry, ...t.logs], periods: [...t.periods, { start: t.startedAt, end: at }], startedAt: at, xpFrom: Math.max(t.xpFrom, at) };
}

export function newTimer(p: { id: string; category: QuitCategory; title: string; goal: QuitGoal; startedAt: number; now: number } & Partial<Pick<QuitTimer, 'limit' | 'money' | 'usage' | 'customMilestones' | 'safetyAck'>> & { why?: string }): QuitTimer {
  const info = categoryInfo(p.category);
  const start = Math.min(p.now, p.startedAt);
  return {
    id: p.id, category: p.category, title: p.title.trim() || info.title, goal: p.goal, limit: p.limit,
    startedAt: start, createdAt: p.now, xpFrom: p.now, money: p.money, usage: p.usage, safetyAck: p.safetyAck,
    periods: [], milestones: {}, seen: [], customMilestones: (p.customMilestones ?? []).filter((h) => h > 0 && h <= MAX_CUSTOM_HOURS),
    logs: [], uses: [], notes: [],
    plan: { reasons: p.why?.trim() ?? '', triggers: [], strategies: info.strategies.slice(0, 2), alternatives: info.alternatives.slice(0, 3), supporter: '' },
  };
}

// ---- Support (built-in guidance; no AI, no health claims) ------------------------------------------
const FEELING_TIP: Record<string, string> = {
  Bored: 'Boredom is a common trigger. Keep a short list of 3 things you enjoy and pick one.',
  Stressed: 'When stress hits, breathe out slowly for longer than you breathe in, five times, then move for 5 minutes.',
  Anxious: 'Breathe in for 4, out for 6. Then name 5 things you can see.',
  Tired: 'Tiredness makes cravings louder. An early night is a real strategy.',
  Lonely: 'Message one person, even just “hey”. Connection helps.',
  Sad: 'Write two sentences about how you feel, then step outside for a few minutes.',
  Angry: 'Move first, decide later: a fast 5-minute walk.',
  Restless: 'Use the energy: 20 squats or a quick stretch.',
  'Avoiding something': 'Do just the first 2 minutes of what you’re avoiding.',
  Celebrating: 'Celebrate with something that adds to your day, like a good meal or a call.',
};

export type Guidance = { focus: string; steps: string[]; alternatives: string[]; strategies: string[]; encouragement: string; insight: string | null };

/** Built-in quit support: triggers, cravings, alternatives, the user's plan and encouragement. */
export function quitGuidance(t: QuitTimer, now: number, insight: string | null = null): Guidance {
  const info = categoryInfo(t.category);
  const free = parts(t.startedAt, now);
  const recent = t.logs.find((l) => l.kind === 'setback' && now - l.at < 3 * DAY);
  const worked = new Map<string, number>();
  for (const l of t.logs) if (l.outcome === 'resisted' && l.replacement) worked.set(l.replacement, (worked.get(l.replacement) ?? 0) + 1);
  const proven = [...worked.entries()].sort((a, b) => b[1] - a[1]).map(([r]) => r);
  const alternatives = [...new Set([...proven, ...t.plan.alternatives, ...info.alternatives])].filter(Boolean).slice(0, 6);
  const strategies = [...new Set([...t.plan.strategies, ...info.strategies])].filter(Boolean).slice(0, 4);
  const triggers = t.plan.triggers.length ? t.plan.triggers : [];
  const steps: string[] = [];
  if (recent) steps.push('After a setback, aim small: get through the next craving, then the next.');
  else if (free.days < 3) steps.push('The first days are often the hardest. Plan your next few hours, not the whole future.');
  if (triggers.length) steps.push(`Your tricky moments: ${triggers.slice(0, 3).join(', ').toLowerCase()}. Decide now what you’ll do instead.`);
  steps.push(`When a craving comes, open “I’m having an urge” and try “${alternatives[0]}” for 10 minutes.`);
  if (t.goal === 'reduce' && t.limit) steps.push(`Stay within your limit: ${t.limit.amount} ${t.limit.unit} a ${t.limit.per}.`);
  if (t.plan.supporter) steps.push(`If it gets hard, contact ${t.plan.supporter}.`);
  const focus = recent ? 'Starting again, with what you’ve learned.'
    : free.days === 0 ? 'Hour by hour.'
      : free.days < 7 ? `Day ${free.days + 1}. Keep it simple.`
        : free.days < 30 ? `${free.days} days. You’re building something real.`
          : `${free.days} days. Protect it at your trickiest times.`;
  return { focus, steps: steps.slice(0, 4), alternatives, strategies, encouragement: encouragement(t, now), insight };
}

/** Warm, factual encouragement from the user's own numbers. */
export function encouragement(t: QuitTimer, now: number) {
  const free = parts(t.startedAt, now);
  const longest = longestMs(t, now);
  const handled = t.logs.filter((l) => l.kind === 'urge' && l.outcome === 'resisted').length;
  if (handled >= 3) return `You’ve ridden out ${handled} cravings with the urge tool. That skill is yours now.`;
  if (t.periods.length && now - t.startedAt >= longest - 1000 && free.days >= 1) return 'This is your longest period yet. Every hour from here is new ground.';
  if (t.periods.length) return `Your longest period is ${humanDuration(longest)}. You’ve done it before, you can do it again.`;
  if (free.days >= 1) return `${free.days} day${free.days === 1 ? '' : 's'} of choosing this, again and again. That counts.`;
  return 'You made a decision. The next hour is the only one that matters right now.';
}

/** After a setback: what still counts, the trigger, a practical next step. Never shaming. */
export function setbackSupport(t: QuitTimer, trigger: TriggerInfo, now: number) {
  const info = categoryInfo(t.category);
  const longest = longestMs(t, now);
  const badges = Object.keys(t.milestones).length;
  const lines: string[] = [];
  lines.push(badges
    ? `This doesn’t erase anything. Your ${badges} milestone${badges === 1 ? '' : 's'} and your longest period of ${humanDuration(longest)} still count.`
    : 'Recording this honestly is a real step. You know more about what makes this hard than you did yesterday.');
  const feeling = trigger.emotions[0];
  const alt = quitGuidance(t, now).alternatives[0];
  if (feeling && FEELING_TIP[feeling]) lines.push(`It looks like feeling ${feeling.toLowerCase()} played a part. ${FEELING_TIP[feeling]}`);
  else if (trigger.before) lines.push(`It came after “${trigger.before}”. Next time that happens, try “${alt}” first.`);
  else lines.push(`Next time, try “${alt}” first. Even 5 minutes can help a craving pass.`);
  const nextStep = `One practical step for today: ${info.strategies[0].charAt(0).toLowerCase()}${info.strategies[0].slice(1)}.`;
  return { lines, nextStep };
}

// ---- Choosing what to show -------------------------------------------------------------------
/** The one timer for the Home card: an uncelebrated milestone first, then the next milestone soonest. */
export function mostRelevant(timers: QuitTimer[], now: number): QuitTimer | null {
  const live = timers.filter((t) => !t.archivedAt);
  if (!live.length) return null;
  const unseen = live.find((t) => Object.keys(t.milestones).some((h) => !t.seen.includes(Number(h))));
  if (unseen) return unseen;
  return [...live].sort((a, b) => (progress(a, now).remainingMs || Infinity) - (progress(b, now).remainingMs || Infinity))[0];
}

// ---- Notifications (data only; src/lib/notify.ts schedules them) ----------------------------------
export type QuitReminder = { key: string; at: number; title: string; body: string; href: string; kind: 'milestone' | 'morning' | 'progress' | 'evening' | 'craving' | 'followup'; craving?: boolean };

const minutesOf = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export function inQuietAt(at: number, start: string, end: string) {
  const d = new Date(at);
  const m = d.getHours() * 60 + d.getMinutes();
  const s = minutesOf(start); const e = minutesOf(end);
  return s > e ? m >= s || m < e : m >= s && m < e;
}
/** A wall-clock time on a local date (local setHours, so time zones and DST are the OS's job). */
export function localAt(date: string, hhmm: string) {
  const d = fromKey(date);
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}
/** Push a time out of quiet hours to the end of them. */
function afterQuiet(at: number, n: QuitNotif) {
  if (!inQuietAt(at, n.quietStart, n.quietEnd)) return at;
  const day = dateKey(new Date(at));
  const end = localAt(day, n.quietEnd);
  return end > at ? end : localAt(addDays(day, 1), n.quietEnd);
}

/** Text for a lock screen or the inbox. Private wording never says what the timer is for. */
export function quitText(t: QuitTimer, kind: QuitReminder['kind'], privateText: boolean, extra: { hours?: number; now?: number } = {}) {
  const now = extra.now ?? Date.now();
  const days = parts(t.startedAt, now).days;
  const free = t.goal === 'quit' ? 'free' : 'in control';
  const what = t.goal === 'quit' ? ` from ${t.title.toLowerCase()}` : ` of ${t.title.toLowerCase()}`;
  switch (kind) {
    case 'milestone': return privateText
      ? { title: 'New milestone reached', body: `${milestoneLabel(extra.hours ?? 0)}. Tap to see it.` }
      : { title: `${milestoneLabel(extra.hours ?? 0)} ${free}${what}`, body: 'A new milestone. Take a moment to notice it.' };
    case 'morning': return privateText
      ? { title: 'Good morning', body: 'A new day. Your plan is ready when you need it.' }
      : { title: `Day ${days + 1} ${free}${what}`, body: 'A new day. Your plan is ready when you need it.' };
    case 'progress': {
      const p = progress(t, now);
      return privateText
        ? { title: 'Progress check', body: p.next ? `${humanDuration(p.remainingMs)} to your next milestone.` : 'You’re past every milestone. Keep going.' }
        : { title: `${humanDuration(now - t.startedAt)} ${free}${what}`, body: p.next ? `${humanDuration(p.remainingMs)} to ${milestoneLabel(p.next)}.` : 'You’re past every milestone. Keep going.' };
    }
    case 'evening': return { title: 'Evening reflection', body: privateText ? 'A minute to note how today went.' : `How did today go with ${t.title.toLowerCase()}? A minute to note it.` };
    case 'craving': return privateText
      ? { title: 'A tricky time is coming up', body: 'You have a plan. Need a hand?' }
      : { title: `Tricky time for ${t.title.toLowerCase()}`, body: 'You have a plan. Tap “I’m having an urge” if it gets hard.' };
    case 'followup': return { title: 'Checking in', body: 'Yesterday was hard. Today is a new chance: one small step is enough.' };
  }
}

/**
 * Every quit reminder from `now` over the next `days` days: milestones (scheduled from the saved start,
 * so they arrive even when the app is closed), optional daily reminders, craving support at the user's
 * tricky times, and a follow-up after a setback the user recorded (never assumed from silence).
 */
export function planQuitNotifications(st: QuitState, now: number, days = 2): QuitReminder[] {
  const n = st.notif;
  if (!n.on) return [];
  const live = st.timers.filter((t) => !t.archivedAt);
  if (!live.length) return [];
  const out: QuitReminder[] = [];
  const paused = (at: number) => !!n.pausedUntil && at < n.pausedUntil;

  if (n.milestones) for (const t of live) {
    const upcoming = allMilestones(t).filter((h) => t.milestones[String(h)] === undefined && t.startedAt + h * HOUR > now && t.startedAt + h * HOUR < now + 60 * DAY).slice(0, 3);
    for (const h of upcoming) {
      const at = afterQuiet(t.startedAt + h * HOUR, n);
      if (paused(at)) continue;
      out.push({ key: `quit-ms:${t.id}:${h}`, at, kind: 'milestone', href: `/break/quit/${t.id}`, ...quitText(t, 'milestone', n.privateText, { hours: h, now: at }) });
    }
  }

  const lead = mostRelevant(live, now)!;
  const today = dateKey(new Date(now));
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const wd = weekday(date);
    const onDay = n.frequency === 'daily' || (n.frequency === 'often' && [1, 3, 5].includes(wd)) || (n.frequency === 'weekly' && wd === 0);
    const add = (kind: QuitReminder['kind'], hhmm: string, t: QuitTimer, id = '', craving = false) => {
      const at = localAt(date, hhmm);
      if (at <= now || paused(at) || inQuietAt(at, n.quietStart, n.quietEnd)) return;
      out.push({ key: `quit-${kind}:${id || t.id}:${date}`, at, kind, href: craving ? `/break/urge?quit=${t.id}` : kind === 'evening' ? `/break/quit/${t.id}?tab=notes` : `/break/quit/${t.id}`, craving, ...quitText(t, kind, n.privateText, { now: at }) });
    };
    if (onDay && n.morning) add('morning', n.morningTime, lead);
    if (onDay && n.progress) add('progress', n.progressTime, lead);
    if (onDay && n.evening) add('evening', n.eveningTime, lead);
    // Cravings are support, not engagement: every day at the user's own tricky times.
    if (n.cravings) for (const time of n.cravingTimes.slice(0, 3)) add('craving', time, lead, `${lead.id}:${time.replace(':', '')}`, true);
  }

  if (n.followUps) for (const t of live) {
    const sb = t.logs.find((l) => l.kind === 'setback');
    if (!sb || now - sb.at > 36 * HOUR) continue;
    const at = afterQuiet(localAt(addDays(dateKey(new Date(sb.at)), 1), n.morningTime), n);
    if (at > now && !paused(at)) out.push({ key: `quit-follow:${sb.id}`, at, kind: 'followup', href: `/break/quit/${t.id}`, ...quitText(t, 'followup', n.privateText) });
  }

  return out.sort((a, b) => a.at - b.at).slice(0, 24);
}

import type { IconName } from '@/components/icon';
import { BOSSES, type Boss } from '@/data/bosses';
import { GOALS } from '@/data/goals';
import { generatePlan, type Assessment, type Plan, type PlanAction, type PlanSection } from '@/lib/plan';
import { lastDays } from '@/lib/dates';
import { isDone, type Habit } from '@/store/app';
import type { Pillar } from '@/theme';

// "My Development Plan": the plan you design yourself, any time after onboarding.
//
// Onboarding (src/app/(onboarding)) introduces ASCEND once and is gated only by
// `profile.onboarded`. This file never reads or writes that flag. Plan state is separate:
//   plan created     → state.plan !== null || state.planHistory.length > 0
//   active plan      → state.plan with status 'active' (or no status: plans made before this update)
//   setup in progress → state.planSetup !== null (saved, so closing the app resumes where you were)
//
// The plan itself is built on the device by ASCEND's plan engine (src/lib/plan.ts) from your
// answers here, then trimmed to a manageable number of actions that fit the time you have.

export type PlanLevel = 'beginner' | 'intermediate' | 'advanced';
export type CoachTone = 'supportive' | 'direct' | 'calm';

export type PlanPrefs = {
  areas: string[]; // PLAN_AREAS ids
  goals: string[]; // GOALS ids (specific aims inside the chosen areas), optional
  customGoal: string; // in your own words, optional; becomes a Journey goal
  priorities: string[]; // the areas that matter most, most important first
  minutes: number; // realistic daily time
  level: PlanLevel;
  weeks: number; // how long the first plan runs
  coach: CoachTone;
  notes: string; // anything the coach should know (injuries, schedule), optional
};

export type PlanGoal = { title: string; pillar: Pillar; days: number; milestones: string[] };
export type PlanMilestone = { week: number; title: string };

/** Metadata the development plan adds on top of the engine's Plan. All optional: older plans still load. */
export type PlanMeta = {
  id?: string;
  status?: 'active' | 'paused';
  prefs?: PlanPrefs;
  startDate?: string; // date key of activation
  activatedAt?: number;
  pausedAt?: number;
  pausedHabitIds?: string[]; // only the habits the plan paused, so resuming leaves your own pauses alone
  weeks?: number;
  goal?: PlanGoal | null;
  timeline?: PlanMilestone[];
  weeklyTarget?: number; // missions per week that count as "on track"
  challengeId?: string | null; // a suggested boss challenge
  joinChallenge?: boolean;
  variant?: number;
};

export type PlanSetup = { mode: 'create' | 'edit'; step: number; prefs: PlanPrefs; preview: (Plan & PlanMeta) | null; startedAt: number };
export type PlanRecord = { id: string; title: string; createdAt: number; activatedAt?: number; endedAt: number; weeks?: number; areas: string[] };

export const PLAN_AREAS: { id: string; label: string; sub: string; icon: IconName; goals: string[]; sections: PlanSection['id'][] }[] = [
  { id: 'fitness', label: 'Fitness', sub: 'Strength, energy, body', icon: 'dumbbell', goals: ['fitness', 'muscle', 'athletic'], sections: ['physical'] },
  { id: 'discipline', label: 'Discipline', sub: 'Show up every day', icon: 'shield', goals: ['discipline', 'consistency', 'routines'], sections: ['discipline'] },
  { id: 'intelligence', label: 'Intelligence', sub: 'Read, learn, think', icon: 'brain', goals: ['reading', 'thinking', 'academics', 'skills'], sections: ['intellect'] },
  { id: 'appearance', label: 'Appearance', sub: 'Grooming and style', icon: 'smile', goals: ['grooming'], sections: ['mental'] },
  { id: 'productivity', label: 'Productivity', sub: 'Focus and get things done', icon: 'check', goals: ['productivity', 'procrastination'], sections: ['discipline'] },
  { id: 'confidence', label: 'Confidence', sub: 'Social skills, presence', icon: 'users', goals: ['confidence'], sections: ['mental'] },
  { id: 'career', label: 'Career', sub: 'Projects and skills', icon: 'trophy', goals: ['career', 'skills'], sections: ['ambition', 'intellect'] },
  { id: 'money', label: 'Financial skills', sub: 'Save, budget, understand money', icon: 'wallet', goals: ['money'], sections: ['ambition', 'intellect'] },
  { id: 'resilience', label: 'Resilience', sub: 'Calm, stress, well-being', icon: 'heart', goals: ['wellbeing'], sections: ['mental'] },
  { id: 'spiritual', label: 'Spiritual growth', sub: 'Private practice', icon: 'sparkles', goals: ['spiritual'], sections: ['spiritual'] },
];

export const areaById = (id: string) => PLAN_AREAS.find((a) => a.id === id);
export const PLAN_DURATIONS = [
  { weeks: 2, label: '2 weeks', sub: 'A quick test run' },
  { weeks: 4, label: '4 weeks', sub: 'Build the habit' },
  { weeks: 8, label: '8 weeks', sub: 'See real change' },
  { weeks: 12, label: '12 weeks', sub: 'A full transformation season' },
];
export const MINUTE_STOPS = [10, 15, 20, 30, 45, 60, 90, 120];

export const DEFAULT_PREFS: PlanPrefs = { areas: [], goals: [], customGoal: '', priorities: [], minutes: 30, level: 'beginner', weeks: 4, coach: 'supportive', notes: '' };

/** Start a setup from what we already know, so nobody re-answers what they told us before. */
export function prefsFrom(plan: (Plan & PlanMeta) | null, a: Assessment | null, tone?: string): PlanPrefs {
  if (plan?.prefs) return { ...DEFAULT_PREFS, ...plan.prefs };
  if (!a) return { ...DEFAULT_PREFS, coach: isTone(tone) ? tone : DEFAULT_PREFS.coach };
  const areas = PLAN_AREAS.filter((x) => x.goals.some((g) => a.goals.includes(g))).map((x) => x.id);
  return {
    ...DEFAULT_PREFS,
    areas,
    goals: [],
    customGoal: a.horizons?.d90 ?? '',
    minutes: a.minutes || DEFAULT_PREFS.minutes,
    level: a.fitness?.level ?? 'beginner',
    coach: a.coach ?? (isTone(tone) ? tone : 'supportive'),
    notes: a.limits ?? '',
  };
}
const isTone = (t: unknown): t is CoachTone => t === 'supportive' || t === 'direct' || t === 'calm';

/** Specific aims you can pick inside the chosen areas. */
export const goalOptions = (areas: string[]) => {
  const ids = [...new Set(PLAN_AREAS.filter((a) => areas.includes(a.id)).flatMap((a) => a.goals))];
  return GOALS.filter((g) => ids.includes(g.id));
};

/** Engine goal ids: the specific aims picked, plus each chosen area's defaults where none was picked. */
export function engineGoals(p: PlanPrefs): string[] {
  const out = new Set<string>();
  for (const id of p.areas) {
    const area = areaById(id);
    if (!area) continue;
    const picked = area.goals.filter((g) => p.goals.includes(g));
    (picked.length ? picked : area.goals.slice(0, 1)).forEach((g) => out.add(g));
  }
  return [...out];
}

const BASE: Assessment = {
  age: '', name: '', lifestyle: '', occupation: '', minutes: 30, phoneHours: 4, goals: [], customGoal: '',
  fitness: { level: 'beginner', place: 'home', equipment: ['none'], days: 3 },
  study: { subject: '', level: 'some', minutes: 30 },
  reading: { topics: [], recent: '0' },
  productivity: { distractions: [], hardest: '', hours: 'evening' },
  faith: null, practices: [], futureSelf: '', blockers: [],
};

/** The plan answers merged into what ASCEND already knows (age, schedule, equipment, faith stay as they were). */
export function assessmentFor(p: PlanPrefs, base: Assessment | null): Assessment {
  const b = base ?? BASE;
  const disciplineChosen = p.areas.includes('discipline') || p.areas.includes('productivity');
  const days = p.level === 'beginner' ? 3 : p.level === 'intermediate' ? 4 : 5;
  return {
    ...b,
    goals: engineGoals(p),
    customGoal: p.customGoal.trim(),
    minutes: p.minutes,
    fitness: { ...b.fitness, level: p.level, days: Math.max(2, Math.min(b.fitness.days || days, days)) },
    study: { ...b.study, level: p.level === 'beginner' ? 'new' : p.level === 'intermediate' ? 'some' : 'advanced' },
    reading: { ...b.reading, recent: p.level === 'beginner' ? '0' : p.level === 'intermediate' ? '1–2' : '3–5' },
    blockers: disciplineChosen ? b.blockers : [],
    futureSelf: p.customGoal.trim() || b.futureSelf,
    coach: p.coach,
    limits: p.notes.trim() || b.limits,
  };
}

/** How many daily actions to start with: few and meaningful, more only with more time and experience. */
export function actionCap(minutes: number, level: PlanLevel) {
  const byTime = minutes <= 15 ? 2 : minutes <= 30 ? 3 : minutes <= 60 ? 4 : 5;
  return level === 'beginner' ? Math.min(byTime, 3) : level === 'intermediate' ? Math.min(byTime, 4) : byTime;
}

const perDay = (a: PlanAction) => a.minutes * (a.days.length / 7);

/** Rank of a section by the areas you said matter most (lower = more important). */
function sectionRank(sec: PlanSection, p: PlanPrefs) {
  const order = [...p.priorities, ...p.areas.filter((a) => !p.priorities.includes(a))];
  const idx = order.findIndex((id) => areaById(id)?.sections.includes(sec.id));
  return idx === -1 ? 99 : idx;
}

const CHALLENGE_FOR: Record<string, string[]> = {
  fitness: ['fitness-30', 'pull-up'], intelligence: ['first-book'], career: ['focus-7'], money: ['first-book'],
  productivity: ['focus-7'], discipline: ['morning-21', 'discipline-30'], resilience: ['morning-21'], confidence: ['discipline-30'],
  appearance: ['morning-21'], spiritual: ['morning-21'],
};

/** One relevant boss challenge that fits inside the plan's length. */
export function suggestChallenge(p: PlanPrefs): Boss | null {
  const order = [...p.priorities, ...p.areas];
  for (const id of order) {
    for (const bid of CHALLENGE_FOR[id] ?? []) {
      const b = BOSSES.find((x) => x.id === bid);
      if (b && b.days <= Math.max(14, p.weeks * 7 + 7)) return b;
    }
  }
  return BOSSES.find((b) => b.id === 'focus-7') ?? null;
}

/**
 * Build a development plan from the setup answers. Same answers → same plan; `variant` ("Regenerate") swaps
 * in alternative actions for the lower-priority areas and the remaining slots.
 */
export function buildDevelopmentPlan(p: PlanPrefs, base: Assessment | null, variant = 0): Plan & PlanMeta {
  const a = assessmentFor(p, base);
  const raw = generatePlan(a);
  const sections = [...raw.sections].sort((x, y) => sectionRank(x, p) - sectionRank(y, p));

  // Pick a manageable set: the lead action of every section in priority order, then supporting
  // actions, while the daily time still fits.
  const cap = actionCap(p.minutes, p.level);
  const keep = new Map<string, PlanAction[]>(sections.map((s) => [s.id, []]));
  let count = 0;
  let used = 0;
  const fits = (ac: PlanAction) => count === 0 || used + perDay(ac) <= p.minutes * 1.15;
  // "Regenerate" (variant > 0) offers a different lead action for every area except the top priority.
  const leadIndex = (sec: PlanSection, i: number) => (i === 0 || sec.actions.length < 2 ? 0 : variant % sec.actions.length);
  sections.forEach((sec, i) => {
    const lead = sec.actions[leadIndex(sec, i)];
    if (!lead || count >= cap || !fits(lead)) return;
    keep.get(sec.id)!.push(lead); count++; used += perDay(lead);
  });
  const support = sections.flatMap((sec) => sec.actions.filter((ac) => !keep.get(sec.id)!.includes(ac)).map((ac) => ({ sec, ac })));
  const shift = support.length ? variant % support.length : 0;
  for (const { sec, ac } of [...support.slice(shift), ...support.slice(0, shift)]) {
    if (count >= cap) break;
    if (!fits(ac)) continue;
    keep.get(sec.id)!.push(ac); count++; used += perDay(ac);
  }

  const out: PlanSection[] = sections.map((sec) => {
    const kept = keep.get(sec.id)!;
    // A section with nothing kept stays visible (switched off) so you can add it back in review.
    if (!kept.length) return { ...sec, actions: sec.actions.slice(0, 1), status: 'rejected' as const, minutesPerDay: sec.actions[0] ? perDay(sec.actions[0]) : 0, note: 'Left out so your plan stays manageable. Switch it on if you have the time.' };
    return { ...sec, actions: kept, status: 'accepted' as const, minutesPerDay: kept.reduce((t, x) => t + perDay(x), 0) };
  });

  const accepted = out.filter((s) => s.status === 'accepted');
  const lead = accepted[0];
  const weekly = accepted.flatMap((s) => s.actions).reduce((t, x) => t + x.days.length, 0);
  const weeks = p.weeks;
  const mid = Math.max(2, Math.round(weeks / 2));
  const timeline: PlanMilestone[] = [
    { week: 1, title: `Complete ${Math.max(1, Math.round(weekly * 0.8))} of ${weekly} planned missions` },
    ...(lead?.milestones[0] && weeks >= 3 ? [{ week: Math.min(2, weeks), title: lead.milestones[0] }] : []),
    ...(lead?.milestones[1] && weeks >= 4 ? [{ week: mid, title: lead.milestones[1] }] : []),
    { week: weeks, title: p.customGoal.trim() ? `Check in on: ${p.customGoal.trim()}` : 'Review your plan and choose what’s next' },
  ];
  const leadArea = areaById(p.priorities[0] ?? p.areas[0] ?? '');
  const goal: PlanGoal | null = lead ? {
    title: p.customGoal.trim() || `${leadArea?.label ?? lead.title}: ${weeks}-week plan`,
    pillar: lead.actions[0]?.pillar ?? 'growth',
    days: weeks * 7,
    milestones: [...timeline.map((m) => `Week ${m.week}: ${m.title}`)],
  } : null;
  const challenge = suggestChallenge(p);
  const total = Math.round(used);
  const strengths = [
    total <= p.minutes ? `About ${total} min a day — inside the ${p.minutes} minutes you have.` : `About ${total} min a day. Switch off a section below if that’s too much.`,
    `${count} daily action${count === 1 ? '' : 's'} to start. More come when these feel easy.`,
  ];

  return {
    ...raw,
    sections: out,
    strengths,
    profileLine: `${p.areas.map((id) => areaById(id)?.label).filter(Boolean).join(' · ')} · ${p.minutes} min/day · ${weeks} weeks`,
    prefs: p,
    weeks,
    goal,
    timeline,
    weeklyTarget: Math.max(1, Math.round(weekly * 0.8)),
    challengeId: challenge?.id ?? null,
    joinChallenge: false,
    variant,
  };
}

/** Recalculate totals after switching a section on or off in review. */
export function toggleSection(plan: Plan & PlanMeta, id: string): Plan & PlanMeta {
  return { ...plan, sections: plan.sections.map((x) => (x.id === id ? { ...x, status: x.status === 'accepted' ? 'rejected' : 'accepted', note: x.status === 'accepted' ? x.note : undefined } : x)) };
}

export const planActions = (plan: Plan | null) => (plan ? plan.sections.filter((x) => x.status === 'accepted').flatMap((x) => x.actions) : []);
export const planMinutes = (plan: Plan | null) => Math.round(planActions(plan).reduce((t, x) => t + perDay(x), 0));

export function planTitle(plan: (Plan & PlanMeta) | null) {
  if (!plan) return 'My plan';
  const names = (plan.prefs?.areas ?? []).map((id) => areaById(id)?.label).filter(Boolean) as string[];
  if (names.length) return names.slice(0, 3).join(' · ');
  return plan.sections.filter((x) => x.status === 'accepted').map((x) => x.title).slice(0, 2).join(' · ') || 'My plan';
}

/** Week of the plan (1-based) and whether it has run its course. */
export function planWeek(plan: (Plan & PlanMeta) | null, today: string) {
  if (!plan?.startDate || !plan.weeks) return null;
  const start = new Date(plan.startDate + 'T00:00:00').getTime();
  const now = new Date(today + 'T00:00:00').getTime();
  const week = Math.floor(Math.max(0, now - start) / (7 * 86_400_000)) + 1;
  return { week: Math.min(week, plan.weeks), of: plan.weeks, finished: week > plan.weeks };
}

type StateLike = { profile: { onboarded: boolean }; plan: (Plan & PlanMeta) | null; planHistory: PlanRecord[]; planSetup: PlanSetup | null };
/** The four separate states. Onboarding never decides whether you can make a plan. */
export function planState(s: StateLike) {
  return {
    onboardingDone: s.profile.onboarded,
    planCreated: !!s.plan || s.planHistory.length > 0,
    activePlan: !!s.plan && s.plan.status !== 'paused',
    paused: s.plan?.status === 'paused',
    setupInProgress: !!s.planSetup,
  };
}

/** A short, tone-aware word from the coach about the active plan. */
export function coachNote(plan: (Plan & PlanMeta) | null, tone: string, doneThisWeek: number, today: string) {
  if (!plan) return null;
  if (plan.status === 'paused') return tone === 'direct' ? 'Plan paused. Resume when you’re ready — your progress is saved.' : 'Your plan is paused. Everything is saved for when you come back.';
  const w = planWeek(plan, today);
  const target = plan.weeklyTarget ?? 0;
  const first = plan.sections.find((x) => x.status === 'accepted');
  if (w?.finished) return 'You finished your plan. Review it and choose your next one.';
  if (target && doneThisWeek >= target) return tone === 'direct' ? `Weekly target hit (${doneThisWeek}/${target}). Keep the standard.` : tone === 'calm' ? `${doneThisWeek} of ${target} this week. A steady week.` : `You hit this week’s target — ${doneThisWeek} of ${target}! Great work.`;
  const left = Math.max(0, target - doneThisWeek);
  const focus = first ? first.title.toLowerCase() : 'your plan';
  if (tone === 'direct') return `${left} mission${left === 1 ? '' : 's'} left for this week’s target. Start with ${focus}.`;
  if (tone === 'calm') return `${doneThisWeek} of ${target} this week. One small step on ${focus} is enough today.`;
  return `${doneThisWeek} of ${target} missions this week. Focus on ${focus} next — you’ve got this.`;
}

/** Plan missions done this week (Monday to today). */
export function planDoneThisWeek(s: Parameters<typeof isDone>[0] & { habits: Habit[] }, today: string) {
  const dow = new Date(today + 'T00:00:00').getDay();
  const days = lastDays(((dow + 6) % 7) + 1, today);
  return s.habits.filter((h) => h.mission && !h.archivedAt).reduce((n, h) => n + days.filter((d) => isDone(s, h.id, d)).length, 0);
}

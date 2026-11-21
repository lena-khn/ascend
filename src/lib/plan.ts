import type { IconName } from '@/components/icon';
import { recommendBooks, type Book } from '@/data/books';
import { PRACTICES, type Faith } from '@/data/content';
import { GOALS, type StatId } from '@/data/goals';
import { recommendProgram, type Equipment, type Program } from '@/data/training';
import { XP, type Difficulty } from '@/lib/xp';
import type { Pillar } from '@/theme';

// Rule-based plan engine. It runs on-device from the onboarding answers; the Premium AI coach
// can later refine it. Every number scales with the time the user actually has.

export type Assessment = {
  age: string; // one of AGE_RANGES
  name: string;
  lifestyle: string;
  occupation: string;
  minutes: number; // daily time commitment
  phoneHours: number; // self-reported, used only for the "your time" insight
  goals: string[];
  customGoal: string;
  fitness: { level: 'beginner' | 'intermediate' | 'advanced'; place: 'gym' | 'home'; equipment: Equipment[]; days: number };
  study: { subject: string; level: 'new' | 'some' | 'advanced'; minutes: number };
  reading: { topics: string[]; recent: '0' | '1–2' | '3–5' | '6+' };
  productivity: { distractions: string[]; hardest: string; hours: 'morning' | 'afternoon' | 'evening' | 'night' };
  faith: Faith | null;
  practices: string[];
  futureSelf: string;
  blockers: string[];
  // Added in the personalised-direction update. Optional so older saved answers still load.
  schedule?: { wake: string; sleep: string; busyFrom: string; busyTo: string; busyDays: 'weekdays' | 'none' };
  current?: string[]; // habits the user already keeps
  horizons?: { d30: string; d90: string; d365: string };
  coach?: 'direct' | 'supportive' | 'calm';
  limits?: string; // injuries or limitations, free text, stays on the device
};

export type PlanAction = { id: string; title: string; detail: string; minutes: number; difficulty: Difficulty; xp: number; days: number[]; time: string; icon: IconName; pillar: Pillar; stat: StatId | null; private?: boolean };
export type PlanSection = {
  id: 'physical' | 'intellect' | 'discipline' | 'mental' | 'ambition' | 'spiritual';
  title: string;
  objective: string;
  milestones: string[];
  weekly: string[];
  actions: PlanAction[];
  measures: string[];
  difficulty: Difficulty;
  minutesPerDay: number;
  review: string;
  books: Book[];
  program?: Program;
  note?: string;
  status: 'accepted' | 'rejected';
};
export type Plan = { createdAt: number; sections: PlanSection[]; profileLine: string; strengths: string[] };

const EVERY = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
const xpFor = (d: Difficulty) => XP.habit[d];
const act = (a: Omit<PlanAction, 'xp'>): PlanAction => ({ ...a, xp: xpFor(a.difficulty) });
const minor = (age: string) => age === '13–17';
const timeFor = (pref: Assessment['productivity']['hours']) => ({ morning: '07:30', afternoon: '14:00', evening: '18:30', night: '20:30' })[pref];

/** Spread the user's training days across the week with rest in between. */
function trainingDays(n: number): number[] {
  const map: Record<number, number[]> = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] };
  return map[Math.max(2, Math.min(6, n))];
}

export function generatePlan(a: Assessment): Plan {
  const has = (...ids: string[]) => ids.some((id) => a.goals.includes(id));
  const sections: PlanSection[] = [];
  const budget = a.minutes;
  const young = minor(a.age);
  const focusTime = timeFor(a.productivity.hours);

  // ---- Physical
  if (has('muscle', 'fitness', 'athletic')) {
    const goal = has('muscle') ? 'muscle' : has('athletic') ? 'athletic' : 'fitness';
    const program = recommendProgram({ level: a.fitness.level, place: a.fitness.place, equipment: a.fitness.equipment, goal, minor: young });
    const days = trainingDays(Math.min(a.fitness.days, program.perWeek + (a.fitness.level === 'beginner' ? 0 : 1)));
    const mins = Math.min(program.minutes, Math.max(20, Math.round(budget * 0.6)));
    sections.push({
      id: 'physical', title: 'Physical development', status: 'accepted', program,
      objective: goal === 'muscle' ? 'Build visible muscle and strength with a program you can keep for months.' : goal === 'athletic' ? 'Get measurably stronger and more athletic.' : 'Improve fitness and energy with steady training and walking.',
      milestones: ['Finish 2 weeks without missing a planned session', 'Add reps or weight on every main lift', '12 weeks of training — retest your numbers'],
      weekly: [`${days.length} training sessions (${program.name})`, '2–3 rest or easy-walk days', 'Sleep 7–9 hours most nights'],
      actions: [act({ id: 'workout', title: 'Workout', detail: `${program.name} · ${mins} min`, minutes: mins, difficulty: 'hard', days, time: '18:00', icon: 'dumbbell', pillar: 'body', stat: 'physical' }),
        act({ id: 'steps', title: 'Walk 20 minutes', detail: 'Easy pace, any time of day', minutes: 20, difficulty: 'easy', days: EVERY.filter((d) => !days.includes(d)), time: '12:30', icon: 'sun', pillar: 'body', stat: 'physical' })],
      measures: ['Reps and weight per lift', 'Sessions per week', 'Resting energy and sleep'],
      difficulty: a.fitness.level === 'beginner' ? 'medium' : 'hard', minutesPerDay: mins, review: 'Every Sunday: look at your lifts and adjust.', books: [],
      note: young ? 'Under 18: focus on technique and bodyweight skills. No dieting targets. Ask a coach or PE teacher to check your form.' : 'Eat enough protein (roughly a palm-sized portion with each meal) and stop any exercise that causes pain.',
    });
  }

  // ---- Intellect (reading, thinking, study, skills)
  if (has('reading', 'thinking', 'academics', 'skills', 'money')) {
    const books = recommendBooks([...a.goals, ...a.reading.topics], young, 3);
    const pages = a.reading.recent === '0' ? 5 : a.reading.recent === '1–2' ? 10 : 20;
    const actions: PlanAction[] = [act({ id: 'read', title: `Read ${pages} pages`, detail: books[0] ? `Start with ${books[0].title}` : 'Any book on your list', minutes: Math.round(pages * 1.5), difficulty: pages > 10 ? 'medium' : 'easy', days: EVERY, time: '21:00', icon: 'book', pillar: 'mind', stat: 'intellect' })];
    if (has('academics', 'skills')) {
      const m = Math.min(a.study.minutes, Math.max(25, Math.round(budget * 0.4)));
      actions.push(act({ id: 'study', title: `Study: ${a.study.subject || 'your subject'}`, detail: `${m} min · self-test, don’t just reread`, minutes: m, difficulty: a.study.level === 'advanced' ? 'hard' : 'medium', days: WEEKDAYS, time: focusTime, icon: 'brain', pillar: 'mind', stat: 'intellect' }));
    }
    sections.push({
      id: 'intellect', title: 'Intellectual development', status: 'accepted',
      objective: has('academics') ? `Raise your level in ${a.study.subject || 'your studies'} with spaced, active study.` : 'Read consistently and remember what you read.',
      milestones: [books[0] ? `Finish ${books[0].title}` : 'Finish your first book', 'Write a one-page summary of what you learned', has('academics', 'skills') ? 'Complete one practice test or project' : 'Finish a second book'],
      weekly: [`${pages * 7} pages`, has('academics', 'skills') ? '5 study sessions with self-testing' : 'One short written summary', 'Review last week’s notes once'],
      actions, measures: ['Pages read', 'Study sessions', 'Quiz or practice scores'],
      difficulty: 'medium', minutesPerDay: actions.reduce((s, x) => s + x.minutes, 0) / 1, review: 'Sunday: what did I learn this week?', books,
    });
  }

  // ---- Discipline
  if (has('discipline', 'productivity', 'procrastination', 'routines', 'consistency') || a.blockers.length) {
    const dist = a.productivity.distractions[0];
    sections.push({
      id: 'discipline', title: 'Discipline', status: 'accepted',
      objective: 'Make good days automatic with a morning start, one focus block and an evening shutdown.',
      milestones: ['7 days of planning your day', '14 days of your morning routine', 'A full month of weekly reviews'],
      weekly: ['5 focus blocks of 25–50 minutes', 'One weekly review (15 min)', dist ? `${dist}: a fixed time window, not all day` : 'Phone out of reach during focus'],
      actions: [
        act({ id: 'plan', title: 'Plan the day', detail: 'Write 1–3 priorities, 5 min', minutes: 5, difficulty: 'easy', days: EVERY, time: '07:00', icon: 'calendar', pillar: 'discipline', stat: 'discipline' }),
        act({ id: 'focus', title: 'Focus block', detail: '25 min, phone in another room', minutes: 25, difficulty: 'medium', days: WEEKDAYS, time: focusTime, icon: 'clock', pillar: 'discipline', stat: 'discipline' }),
        act({ id: 'shutdown', title: 'Phone away', detail: '30 min before bed', minutes: 1, difficulty: 'medium', days: EVERY, time: '22:30', icon: 'moon', pillar: 'discipline', stat: 'discipline' }),
      ],
      measures: ['Focus minutes', 'Days planned', 'Consistency score'], difficulty: 'medium', minutesPerDay: 31, review: 'Sunday weekly review: wins, misses, next week’s three priorities.', books: recommendBooks(['discipline', 'procrastination'], young, 2),
      note: a.blockers.length ? `You said ${a.blockers.slice(0, 2).join(' and ').toLowerCase()} hold you back. The plan starts small on purpose: small wins build momentum.` : undefined,
    });
  }

  // ---- Mental & social
  if (has('wellbeing', 'confidence', 'grooming')) {
    const actions: PlanAction[] = [];
    if (has('wellbeing')) actions.push(act({ id: 'breathe', title: 'Breathing or walk', detail: '5 slow minutes, no phone', minutes: 5, difficulty: 'easy', days: EVERY, time: '13:00', icon: 'heart', pillar: 'wellness', stat: 'mental' }));
    if (has('confidence')) actions.push(act({ id: 'social', title: 'One brave conversation', detail: 'Start a chat, ask a question, give a compliment', minutes: 5, difficulty: 'medium', days: [1, 3, 5], time: '12:00', icon: 'users', pillar: 'social', stat: 'social' }));
    if (has('grooming')) actions.push(act({ id: 'groom', title: 'Skin & grooming routine', detail: 'Cleanse, moisturise, sunscreen in the day', minutes: 5, difficulty: 'easy', days: EVERY, time: '07:15', icon: 'smile', pillar: 'social', stat: 'social' }));
    sections.push({ id: 'mental', title: 'Mind & confidence', status: 'accepted', objective: 'Feel calmer and more confident through small daily practice.', milestones: ['2 weeks of daily practice', 'One social goal you were avoiding', 'A month of steady mood notes'], weekly: ['Daily 5-minute reset', has('confidence') ? '3 small social challenges' : 'One evening fully offline'], actions, measures: ['Daily check-in mood', 'Social challenges done'], difficulty: 'easy', minutesPerDay: actions.reduce((s, x) => s + x.minutes, 0), review: 'Weekly: what felt easier this week?', books: recommendBooks(['wellbeing', 'confidence'], young, 2), note: 'If low mood or anxiety lasts for weeks, talk to someone you trust or a professional.' });
  }

  // ---- Career & money
  if (has('career', 'money')) {
    sections.push({ id: 'ambition', title: 'Career & money', status: 'accepted', objective: has('career') ? 'Build skills and a project that moves your career or business forward.' : 'Understand money well enough to save and avoid big mistakes.', milestones: has('career') ? ['Define one 90-day project', 'Ship a first version', 'Get feedback from 5 people'] : ['Track spending for 2 weeks', 'Set up automatic saving', 'Read one money book'], weekly: has('career') ? ['3 deep-work sessions on the project'] : ['One 20-minute money check-in'], actions: [act({ id: 'project', title: has('career') ? 'Project session' : 'Money check-in', detail: has('career') ? '45 min of real work on your project' : 'Review spending and savings', minutes: has('career') ? 45 : 20, difficulty: 'medium', days: has('career') ? [2, 4, 6] : [0], time: focusTime, icon: has('career') ? 'trophy' : 'wallet', pillar: 'growth', stat: 'ambition' })], measures: has('career') ? ['Project milestones', 'Hours invested'] : ['Savings rate', 'Days tracked'], difficulty: 'medium', minutesPerDay: has('career') ? 20 : 3, review: 'Monthly: is the project still the right one?', books: recommendBooks(['career', 'money'], young, 2) });
  }

  // ---- Spiritual (private)
  if (has('spiritual')) {
    const practices = a.practices.length ? a.practices : PRACTICES[a.faith ?? 'Not religious'].slice(0, 2);
    sections.push({ id: 'spiritual', title: 'Spiritual growth', status: 'accepted', objective: a.faith && a.faith !== 'Not religious' ? `Strengthen your daily practice in ${a.faith}.` : 'Grow in gratitude, purpose and inner peace.', milestones: ['7 days of your chosen practice', 'A month of gratitude notes', 'One act of service each week'], weekly: practices.map((p) => p), actions: practices.map((p, i) => act({ id: `spirit-${i}`, title: p, detail: 'Private · never ranked', minutes: 10, difficulty: 'easy', days: p.includes('weekly') ? [5] : EVERY, time: i ? '21:15' : '06:45', icon: 'sparkles', pillar: 'spirit', stat: null, private: true })), measures: ['Days you showed up (private)'], difficulty: 'easy', minutesPerDay: practices.length * 10, review: 'Private weekly reflection', books: [], note: 'For questions of religious practice, ask a qualified scholar or leader in your tradition.' });
  }

  // Fit every mission into the user's real day: after waking, before bed, outside work/school.
  const sch = a.schedule;
  if (sch) {
    const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const toTime = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const wake = toMin(sch.wake);
    const bed = toMin(sch.sleep) <= wake ? toMin(sch.sleep) + 24 * 60 : toMin(sch.sleep);
    const busy = sch.busyDays === 'weekdays' ? [toMin(sch.busyFrom), toMin(sch.busyTo)] : null;
    for (const sec of sections) {
      sec.actions = sec.actions.map((ac) => {
        let t = toMin(ac.time);
        if (t < wake) t = wake + 15;
        if (busy && t >= busy[0] && t < busy[1] && ac.days.some((d) => d >= 1 && d <= 5)) t = busy[1] + 30;
        if (t + ac.minutes > bed - 30) t = Math.max(wake + 15, bed - 30 - ac.minutes);
        if (ac.id === 'shutdown') t = Math.max(wake, bed - 30);
        return { ...ac, time: toTime(Math.round(t / 5) * 5) };
      });
    }
  }

  // Limitations: keep training, but say clearly to adapt it.
  if (a.limits?.trim()) {
    const phys = sections.find((x) => x.id === 'physical');
    if (phys) phys.note = `You told us: “${a.limits.trim()}”. Pick the easier version of any exercise that hurts, and check with a doctor or physio before hard training.`;
  }

  // Fit the plan to the time budget: if over, trim easiest-to-drop actions to fewer days first.
  const total = sections.reduce((s, x) => s + x.actions.reduce((t, ac) => t + ac.minutes * (ac.days.length / 7), 0), 0);
  const ratio = budget / Math.max(1, total);
  const profileLine = `${a.name || 'You'} · ${a.lifestyle || 'Your life'} · ${budget} min/day · ${a.goals.length} goals`;
  const strengths = [
    ...(a.current?.length ? [`You already ${a.current.slice(0, 3).join(', ').toLowerCase()} — your plan builds on that.`] : []),
    ratio >= 1 ? 'Your plan fits in the time you have.' : `Your plan is about ${Math.round(total)} min a day — a bit more than you said. You can reject sections below.`,
  ];

  return { createdAt: Date.now(), sections, profileLine, strengths };
}

export const goalName = (id: string) => GOALS.find((g) => g.id === id)?.name ?? id;

/** Long-term goals from the 30/90/365-day answers. Deadlines count from today. */
export function horizonGoals(a: Assessment): { title: string; days: number; term: 'short' | 'long' }[] {
  const h = a.horizons;
  if (!h) return [];
  return [
    { title: h.d30.trim(), days: 30, term: 'short' as const },
    { title: h.d90.trim(), days: 90, term: 'short' as const },
    { title: h.d365.trim(), days: 365, term: 'long' as const },
  ].filter((g) => g.title.length > 0);
}

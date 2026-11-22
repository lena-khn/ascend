import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { IconName } from '@/components/icon';
import type { Faith } from '@/data/content';
import { PILLAR_STAT, STATS, type StatId } from '@/data/goals';
import { PATH_LEVELS, pathById, pathLevel, pathOfEvent, pathXpOf } from '@/data/paths';
import type { Assessment, Plan } from '@/lib/plan';
import { addDays, dateKey, daysBetween, lastDays, weekday } from '@/lib/dates';
import {
  capAward,
  consistencyScore,
  levelFromXp,
  rankFromXp,
  TASK_MIN_AGE_MS,
  TASKS_WITH_XP_PER_DAY,
  XP,
  type Difficulty,
  type Priority,
} from '@/lib/xp';
import type { Pillar } from '@/theme';

// ---- Types ---------------------------------------------------------------------------
export type Habit = {
  id: string;
  title: string;
  pillar: Pillar;
  icon: IconName;
  difficulty: Difficulty;
  days: number[]; // 0 = Sunday
  time: string; // HH:mm
  kind: 'build' | 'break';
  why?: string;
  routineId?: string;
  private?: boolean; // spiritual practices are private by default
  detail?: string;
  minutes?: number;
  mission?: string; // plan action id, e.g. 'workout', 'read', 'focus'
  remind?: { before: number | null; overdue: boolean }; // minutes before; nudge if still open 2 h later
  useShort?: boolean; // run the shorter version of this mission
  order?: number; // user-chosen position in Today's missions
  level?: 'beginner' | 'intermediate' | 'advanced';
  createdAt: number;
};

export type TaskCategory = 'personal' | 'work' | 'school' | 'shopping' | 'appointment' | 'errand';
/** Everyday tasks (shopping, appointments…) never earn XP; only goal steps do. */
export type Task = { id: string; title: string; date: string; priority: Priority; time?: string; done: boolean; doneAt?: number; createdAt: number; goalId?: string; xpAwarded?: number; category?: TaskCategory; note?: string; movedTo?: string; subtasks?: { id: string; title: string; done: boolean }[] };
export type Milestone = { id: string; title: string; done: boolean };
export type Goal = { id: string; title: string; pillar: Pillar; term: 'short' | 'long'; deadline: string; why?: string; milestones: Milestone[]; createdAt: number; completedAt?: number };
export type Routine = { id: string; name: string; kind: 'morning' | 'night' | 'gym' | 'study' | 'work' | 'custom'; time: string; habitIds: string[] };
export type XpEvent = { id: string; at: number; date: string; amount: number; label: string; source: string; ref?: string; stat?: StatId | null };
export type WorkoutSet = { exercise: string; reps: number; weight?: number };
export type WorkoutLog = { id: string; date: string; at: number; title: string; programId?: string; sets: WorkoutSet[]; minutes: number };
export type ReadingItem = { bookId: string; status: 'want' | 'reading' | 'done'; pagesRead: number; notes: string[] };
export type MoodLog = { at: number; date: string; mood: string; action?: string; done: boolean; kind: 'low' | 'comeback' };
export type Photo = { id: string; uri: string; date: string; note: string };
export type Post = { id: string; at: number; text: string; kind: 'win' | 'checkin' | 'workout' | 'study' };
export type Tone = 'direct' | 'supportive' | 'calm';
export type Correction = { at: number; ref: string; label: string; reason: string };
export type DayReflection = { date: string; well: string; stopped: string; differently: string };
export type Prefs = { haptics?: boolean; sound: boolean; reduceCelebrations: boolean; tone: Tone; quotes: boolean; quietStart: string; quietEnd: string; notify: Record<string, boolean>; home: Record<string, boolean> };
export type CheckIn = { date: string; completed: string; struggled: string; win: string; next: string };
export type Reflection = { id: string; date: string; kind: 'gratitude' | 'reflection'; text: string };
export type ArcRule = { id: string; text: string; pillar: Pillar; perWeek: number };
export type Arc = { challengeId: string; startDate: string; days: number; rules: ArcRule[]; signedAt?: number; why: string; shareWithGroup: boolean };

export type Celebration =
  | { type: 'xp'; amount: number; label: string }
  | { type: 'level'; level: number }
  | { type: 'rank'; rank: string }
  | { type: 'community'; name: string }
  | { type: 'achievement'; id: string }
  | { type: 'pr'; label: string }
  | { type: 'allDone' }
  | { type: 'boss'; id: string }
  | { type: 'path'; id: string; level: number }
  | { type: 'accepted'; title: string }
  | { type: 'newDay'; count: number };

export type Profile = {
  name: string;
  areas: string[];
  faith: Faith | null;
  paths: string[];
  minutes: number;
  bestTimes: string[];
  wake: string;
  sleep: string;
  onboarded: boolean;
  premium: null | { plan: 'monthly' | 'annual'; since: number; renews: string };
  privateProfile: boolean;
  joinedAt: number;
};

type State = {
  profile: Profile;
  habits: Habit[];
  completions: Record<string, string[]>; // habitId -> date keys
  tasks: Task[];
  goals: Goal[];
  routines: Routine[];
  xp: XpEvent[];
  achievements: Record<string, number>;
  recovered: string[]; // date keys recovered with a comeback mission
  checkIns: CheckIn[];
  reflections: Reflection[];
  arc: Arc | null;
  weeklyChallengeJoined: boolean;
  celebrations: Celebration[];
  assessment: Assessment | null;
  plan: Plan | null;
  workouts: WorkoutLog[];
  prs: Record<string, number>; // best reps (bodyweight) or weight per exercise
  reading: ReadingItem[];
  focus: { at: number; date: string; minutes: number; kind: string }[];
  moods: MoodLog[];
  photos: Photo[];
  posts: Post[];
  groupIds: string[];
  skills: Record<string, number>; // current step per skill progression
  prefs: Prefs;
  completedAt: Record<string, number>; // `${habitId}:${date}` -> timestamp
  corrections: Correction[]; // transparent audit log
  paused: string[]; // date keys paused for illness, injury or rest
  dayReflections: DayReflection[];
  skipped: Record<string, string[]>; // habitId -> dates moved off (not missed)
  bestStreak: number;
  adaptDismissed: string[]; // coach suggestions the user said no to
  comebackStart: string | null; // first day back after 3+ missed days
  character: { title: string; frame: string; background: string; effect: string };
  bosses: Record<string, { start: string; stage: number; wonAt?: number }>;
  lastOpened: string | null; // last day the dashboard was opened (for the daily refresh moment)
};

type Actions = {
  setCharacter: (p: Partial<State['character']>) => void;
  acceptMission: (title: string) => void;
  dropToasts: () => void;
  openDay: (date: string, missions: number) => void;
  startBoss: (id: string) => void;
  quitBoss: (id: string) => void;
  passBossStage: (id: string) => void;
  claimBoss: (id: string, xp: number, name: string) => void;
  addSubtask: (taskId: string, title: string) => void;
  toggleSubtask: (taskId: string, subId: string) => void;
  setProfile: (p: Partial<Profile>) => void;
  finishOnboarding: (habits: Omit<Habit, 'id' | 'createdAt'>[]) => void;
  addHabit: (h: Omit<Habit, 'id' | 'createdAt'>) => string;
  removeHabit: (id: string) => void;
  toggleHabit: (id: string, date?: string) => void;
  addTask: (t: Pick<Task, 'title' | 'priority' | 'time' | 'goalId' | 'category' | 'note'> & { date?: string }) => void;
  editTask: (id: string, p: Partial<Pick<Task, 'title' | 'priority' | 'time' | 'category' | 'note' | 'date'>>) => void;
  skipToday: (habitId: string) => void;
  moveHabit: (habitId: string, dir: -1 | 1, ids: string[]) => void;
  dismissAdapt: (key: string) => void;
  startComeback: (date: string) => void;
  endComeback: () => void;
  toggleTask: (id: string) => void;
  removeTask: (id: string) => void;
  addGoal: (g: Omit<Goal, 'id' | 'createdAt'>) => string;
  toggleMilestone: (goalId: string, milestoneId: string) => void;
  addRoutine: (r: Omit<Routine, 'id'>) => string;
  recoverDay: (date: string) => void;
  /** One-off reward (quest, weekly challenge). `ref` must be unique per reward per period. */
  claimReward: (ref: string, amount: number, label: string, source: string) => boolean;
  addCheckIn: (c: Omit<CheckIn, 'date'>) => void;
  addReflection: (r: Omit<Reflection, 'id' | 'date'>) => void;
  startArc: (a: Omit<Arc, 'signedAt'>) => void;
  signArc: () => void;
  leaveArc: () => void;
  joinWeeklyChallenge: () => void;
  setPremium: (plan: 'monthly' | 'annual' | null) => void;
  popCelebration: () => void;
  resetAll: () => void;
  setAssessment: (a: Assessment) => void;
  setPlan: (p: Plan) => void;
  applyPlan: () => void;
  logWorkout: (w: Omit<WorkoutLog, 'id' | 'at' | 'date'>) => void;
  addBook: (bookId: string, status?: ReadingItem['status']) => void;
  logPages: (bookId: string, pages: number, total: number) => void;
  addNote: (bookId: string, note: string) => void;
  logFocus: (minutes: number, kind: string) => void;
  logMood: (m: Omit<MoodLog, 'at' | 'date'>) => void;
  addPhoto: (uri: string, note: string) => void;
  removePhoto: (id: string) => void;
  addPost: (text: string, kind: Post['kind']) => void;
  toggleGroup: (id: string) => void;
  setSkill: (skill: string, step: number) => void;
  setPrefs: (p: Partial<Prefs>) => void;
  correctHabit: (id: string, reason: string) => void;
  correctTask: (id: string, reason: string) => void;
  rescheduleTask: (id: string, date: string) => void;
  updateHabit: (id: string, p: Partial<Habit>) => void;
  pauseDays: (days: number) => void;
  resume: () => void;
  addDayReflection: (r: Omit<DayReflection, 'date'>, date?: string) => void;
};

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const initial: State = {
  profile: { name: '', areas: [], faith: null, paths: [], minutes: 30, bestTimes: ['Morning'], wake: '06:30', sleep: '23:00', onboarded: false, premium: null, privateProfile: false, joinedAt: Date.now() },
  habits: [],
  completions: {},
  tasks: [],
  goals: [],
  routines: [],
  xp: [],
  achievements: {},
  recovered: [],
  checkIns: [],
  reflections: [],
  arc: null,
  weeklyChallengeJoined: false,
  celebrations: [],
  assessment: null,
  plan: null,
  workouts: [],
  prs: {},
  reading: [],
  focus: [],
  moods: [],
  photos: [],
  posts: [],
  groupIds: [],
  skills: {},
  completedAt: {},
  corrections: [],
  paused: [],
  dayReflections: [],
  skipped: {},
  bestStreak: 0,
  adaptDismissed: [],
  comebackStart: null,
  character: { title: 't-initiate', frame: 'frame-plain', background: 'bg-night', effect: 'fx-none' },
  bosses: {},
  lastOpened: null,
  prefs: { sound: true, reduceCelebrations: false, tone: 'direct', quotes: true, quietStart: '22:30', quietEnd: '07:00', notify: { missions: true, group: true, level: true, challenge: true, friends: false, reading: true }, home: { missions: true, workout: true, progress: true, goals: true, community: true } },
};

// ---- Derived helpers (pure) ----------------------------------------------------------
export const totalXp = (s: Pick<State, 'xp'>) => s.xp.reduce((a, e) => a + e.amount, 0);
/** Rank with all its requirements: XP, achievements unlocked and best streak. */
export const rankOf = (s: Pick<State, 'xp' | 'achievements' | 'bestStreak'>) => rankFromXp(totalXp(s), Object.keys(s.achievements).length, s.bestStreak);
export const xpOn = (s: Pick<State, 'xp'>, date: string) => s.xp.filter((e) => e.date === date).reduce((a, e) => a + e.amount, 0);
export const isScheduled = (h: Habit, date: string) => h.days.includes(weekday(date));
export const isDone = (s: Pick<State, 'completions'>, habitId: string, date: string) => (s.completions[habitId] ?? []).includes(date);

export const isSkipped = (s: { skipped?: Record<string, string[]> }, habitId: string, date: string) => (s.skipped?.[habitId] ?? []).includes(date);

export function dayStats(s: Pick<State, 'habits' | 'completions' | 'recovered'> & { paused?: string[]; skipped?: Record<string, string[]> }, date: string) {
  if (s.paused?.includes(date)) return { planned: 0, done: 0, recovered: false, paused: true };
  const planned = s.habits.filter((h) => isScheduled(h, date) && !isSkipped(s, h.id, date) && h.createdAt <= new Date(date + 'T23:59:59').getTime());
  const done = planned.filter((h) => isDone(s, h.id, date)).length;
  const recovered = s.recovered.includes(date);
  return { planned: planned.length, done: recovered ? planned.length : done, recovered };
}

export function consistency(s: Pick<State, 'habits' | 'completions' | 'recovered'>) {
  const sum = (days: string[]) => days.reduce((a, d) => { const x = dayStats(s, d); return { p: a.p + x.planned, d: a.d + x.done }; }, { p: 0, d: 0 });
  const w = sum(lastDays(7));
  const m = sum(lastDays(30));
  return consistencyScore(w.d, w.p, m.d, m.p);
}

/** Days in a row (ending today or yesterday) with at least one habit done or recovered. */
export function streak(s: Pick<State, 'habits' | 'completions' | 'recovered'>) {
  let day = dateKey();
  const active = (d: string) => { const x = dayStats(s, d); return x.recovered || x.done > 0 || (s as { paused?: string[] }).paused?.includes(d) === true; };
  if (!active(day)) day = addDays(day, -1);
  let n = 0;
  while (active(day) && n < 3650) { n++; day = addDays(day, -1); }
  return n;
}

/** The most recent missed day within the last 2 days that can still be recovered. */
export function recoverableDay(s: Pick<State, 'habits' | 'completions' | 'recovered'>): string | null {
  for (const d of [addDays(dateKey(), -1), addDays(dateKey(), -2)]) {
    const x = dayStats(s, d);
    if (x.planned > 0 && x.done === 0 && !x.recovered) return d;
  }
  return null;
}

/** Six public stats: a starting estimate from onboarding plus 1 point per 100 XP earned in that area. */
export function statsOf(s: Pick<State, 'xp' | 'assessment'>) {
  const a = s.assessment;
  const base: Record<StatId, number> = { physical: 5, social: 5, discipline: 5, mental: 5, intellect: 5, ambition: 5 };
  if (a) {
    base.physical += a.fitness.level === 'advanced' ? 10 : a.fitness.level === 'intermediate' ? 5 : 0;
    base.intellect += a.reading.recent === '6+' ? 8 : a.reading.recent === '3–5' ? 5 : a.reading.recent === '1–2' ? 2 : 0;
    base.discipline += Math.max(0, 6 - a.blockers.length * 2);
    base.ambition += a.lifestyle === 'Building a business' ? 5 : 2;
    base.social += a.goals.includes('confidence') ? 0 : 3;
    base.mental += a.goals.includes('wellbeing') ? 0 : 3;
  }
  for (const e of s.xp) if (e.stat) base[e.stat] += e.amount / 100;
  return STATS.map((st) => ({ ...st, value: Math.floor(base[st.id]) }));
}

/** Comeback tracker: restarts after a miss, reset actions done. Personal only, never ranked. */
export function comebackStats(s: Pick<State, 'moods' | 'recovered'>) {
  const done = s.moods.filter((m) => m.done);
  return { comebacks: done.filter((m) => m.kind === 'comeback').length + s.recovered.length, resets: done.filter((m) => m.kind === 'low').length, total: done.length };
}

// ---- Store ---------------------------------------------------------------------------
export const useApp = create<State & Actions>()(
  persist(
    (set, get) => {
      /** Award XP respecting the daily cap; queue level/rank/community celebrations. */
      const award = (amount: number, label: string, source: string, ref?: string, bonus = false, stat: StatId | null = null) => {
        const s = get();
        const today = dateKey();
        const granted = capAward(xpOn(s, today), amount, bonus);
        if (granted <= 0) return 0;
        const before = totalXp(s);
        const after = before + granted;
        const queue: Celebration[] = [{ type: 'xp', amount: granted, label }];
        const lb = levelFromXp(before).level;
        const la = levelFromXp(after).level;
        if (la > lb) queue.push({ type: 'level', level: la });
        const achieved = Object.keys(s.achievements).length;
        const rb = rankFromXp(before, achieved, s.bestStreak).rank;
        const ra = rankFromXp(after, achieved, s.bestStreak).rank;
        if (ra.id !== rb.id) {
          queue.push({ type: 'rank', rank: ra.name });
        }
        const ev: XpEvent = { id: uid(), at: Date.now(), date: today, amount: granted, label, source, ref, stat };
        // Skill path level-up: the matching path grows from this real action.
        const path = pathOfEvent(ev, s.habits);
        let node: string | null = null;
        if (path) {
          const pb = pathXpOf(s, path);
          const lvB = pathLevel(pb).level;
          const lvA = pathLevel(pb + granted).level;
          if (lvA > lvB && pb + granted >= PATH_LEVELS[1]) {
            queue.push({ type: 'path', id: path, level: lvA });
            if (pathById(path).nodes.some((n) => n.level === lvA && n.level > 1) && !pathById(path).private) node = `path-${path}-${lvA}`;
          }
        }
        set({ xp: [...s.xp, ev], celebrations: [...s.celebrations, ...(s.prefs.reduceCelebrations ? queue.filter((q) => q.type !== 'xp') : queue)] });
        if (node) unlock(node);
        if (ra.id === 'rookie') unlock('rookie');
        if (ra.id === 'grinder') unlock('grinder');
        return granted;
      };
      const revoke = (ref: string) => set((s) => ({ xp: s.xp.filter((e) => e.ref !== ref || e.date !== dateKey()) }));
      const unlock = (id: string) => {
        if (get().achievements[id]) return;
        set((s) => ({ achievements: { ...s.achievements, [id]: Date.now() }, celebrations: [...s.celebrations, { type: 'achievement', id }] }));
      };

      /** Completing a workout/reading/focus elsewhere ticks the matching mission for today. */
      const markMission = (mission: string) => {
        const today = dateKey();
        const h = get().habits.find((x) => x.mission === mission && isScheduled(x, today) && !isDone(get(), x.id, today));
        if (h) get().toggleHabit(h.id, today);
        return !!h;
      };

      return {
        ...initial,
        setProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p } })),

        finishOnboarding: (habits) => {
          const now = Date.now();
          const made = habits.map((h) => ({ ...h, id: uid(), createdAt: now - 60_000 }));
          const morning = made.filter((h) => h.time < '12:00').map((h) => h.id);
          const night = made.filter((h) => h.time >= '20:00').map((h) => h.id);
          const routines: Routine[] = [];
          if (morning.length) routines.push({ id: uid(), name: 'Morning routine', kind: 'morning', time: get().profile.wake, habitIds: morning });
          if (night.length) routines.push({ id: uid(), name: 'Night routine', kind: 'night', time: '21:00', habitIds: night });
          set((s) => ({ habits: made, routines, profile: { ...s.profile, onboarded: true, joinedAt: now } }));
        },

        addHabit: (h) => { const id = uid(); set((s) => ({ habits: [...s.habits, { ...h, id, createdAt: Date.now() }] })); return id; },
        removeHabit: (id) => set((s) => ({ habits: s.habits.filter((h) => h.id !== id), routines: s.routines.map((r) => ({ ...r, habitIds: r.habitIds.filter((x) => x !== id) })) })),

        toggleHabit: (id, date = dateKey()) => {
          const s = get();
          const h = s.habits.find((x) => x.id === id);
          if (!h) return;
          const ref = `habit:${id}:${date}`;
          const list = s.completions[id] ?? [];
          // Completions are locked: no unticking (use correctHabit), and history is never rewritten.
          if (list.includes(date) || date !== dateKey()) return;
          set({ completions: { ...s.completions, [id]: [...list, date] }, completedAt: { ...s.completedAt, [`${id}:${date}`]: Date.now() } });
          award(XP.habit[h.difficulty], h.title, 'habit', ref, false, PILLAR_STAT[h.pillar]);
          unlock('first-step');
          const after = get();
          const routine = after.routines.find((r) => r.habitIds.includes(id));
          if (routine && routine.habitIds.every((hid) => isDone(after, hid, date))) award(XP.routineComplete, `${routine.name} complete`, 'routine', `routine:${routine.id}:${date}`);
          const st = dayStats(after, date);
          if (st.planned > 0 && st.done === st.planned) { unlock('full-day'); set((x) => ({ celebrations: [...x.celebrations, { type: 'allDone' }] })); }
          const k = streak(after);
          if (k > get().bestStreak) set({ bestStreak: k });
          if (k >= 3) unlock('three-days');
          if (k >= 7) unlock('week-strong');
          if (k >= 30) unlock('month-strong');
        },

        addTask: (t) => set((s) => ({ tasks: [...s.tasks, { id: uid(), title: t.title, priority: t.priority, time: t.time, goalId: t.goalId, category: t.category ?? (t.goalId ? undefined : 'personal'), note: t.note, date: t.date ?? dateKey(), done: false, createdAt: Date.now() }] })),
        toggleTask: (id) => {
          const s = get();
          const t = s.tasks.find((x) => x.id === id);
          if (!t) return;
          if (t.done || t.date < dateKey()) return; // locked once done; past tasks stay as they were
          const rewardedToday = s.tasks.filter((x) => x.done && x.date === dateKey() && (x.xpAwarded ?? 0) > 0).length;
          const eligible = !!t.goalId && Date.now() - t.createdAt >= TASK_MIN_AGE_MS && rewardedToday < TASKS_WITH_XP_PER_DAY && t.date === dateKey();
          const granted = eligible ? award(XP.task[t.priority], t.title, 'task', `task:${id}`) : 0;
          set((st) => ({ tasks: st.tasks.map((x) => (x.id === id ? { ...x, done: true, doneAt: Date.now(), xpAwarded: granted } : x)) }));
        },
        removeTask: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),

        addGoal: (g) => { const id = uid(); set((s) => ({ goals: [...s.goals, { ...g, id, createdAt: Date.now() }] })); return id; },
        toggleMilestone: (goalId, milestoneId) => {
          const s = get();
          const g = s.goals.find((x) => x.id === goalId);
          if (!g) return;
          const ms = g.milestones.map((m) => (m.id === milestoneId ? { ...m, done: !m.done } : m));
          const m = ms.find((x) => x.id === milestoneId)!;
          const complete = ms.length > 0 && ms.every((x) => x.done);
          set({ goals: s.goals.map((x) => (x.id === goalId ? { ...x, milestones: ms, completedAt: complete ? Date.now() : undefined } : x)) });
          if (m.done) { award(XP.milestone, m.title, 'milestone', `ms:${milestoneId}`, true); unlock('milestone'); } else revoke(`ms:${milestoneId}`);
          if (complete && !g.completedAt) { award(XP.goalComplete, `Goal: ${g.title}`, 'goal', `goal:${goalId}`, true); unlock('goal-done'); }
        },

        addRoutine: (r) => { const id = uid(); set((s) => ({ routines: [...s.routines, { ...r, id }], habits: s.habits.map((h) => (r.habitIds.includes(h.id) ? { ...h, routineId: id } : h)) })); return id; },

        recoverDay: (date) => {
          if (get().recovered.includes(date)) return;
          set((s) => ({ recovered: [...s.recovered, date] }));
          award(XP.comeback, 'Comeback mission', 'comeback', `comeback:${date}`);
          unlock('comeback');
        },

        claimReward: (ref, amount, label, source) => {
          if (get().xp.some((e) => e.ref === ref)) return false;
          return award(amount, label, source, ref) > 0;
        },

        addCheckIn: (c) => {
          const today = dateKey();
          const exists = get().checkIns.some((x) => x.date === today);
          set((s) => ({ checkIns: [...s.checkIns.filter((x) => x.date !== today), { ...c, date: today }] }));
          if (!exists) award(XP.checkIn, 'Daily check-in', 'checkin', `checkin:${today}`);
          const arc = get().arc;
          if (arc && daysBetween(arc.startDate, today) + 1 >= 30) unlock('challenge-30');
        },

        addReflection: (r) => {
          const today = dateKey();
          const first = !get().reflections.some((x) => x.date === today);
          set((s) => ({ reflections: [{ ...r, id: uid(), date: today }, ...s.reflections] }));
          if (first) award(XP.reflection, 'Reflection', 'reflection', `reflection:${today}`);
        },

        startArc: (a) => set({ arc: { ...a } }),
        signArc: () => { set((s) => (s.arc ? { arc: { ...s.arc, signedAt: Date.now() } } : {})); unlock('contract'); },
        leaveArc: () => set({ arc: null }),
        joinWeeklyChallenge: () => set({ weeklyChallengeJoined: true }),

        setPremium: (plan) => {
          const renews = addDays(dateKey(), plan === 'annual' ? 365 : 30);
          set((s) => ({ profile: { ...s.profile, premium: plan ? { plan, since: Date.now(), renews } : null } }));
        },

        popCelebration: () => set((s) => ({ celebrations: s.celebrations.slice(1) })),
        resetAll: () => set({ ...initial, profile: { ...initial.profile, joinedAt: Date.now() } }),

        setAssessment: (a) => set({ assessment: a }),
        setPlan: (p) => set({ plan: p }),
        applyPlan: () => {
          const plan = get().plan;
          if (!plan) return;
          const now = Date.now() - 60_000;
          const keep = get().habits.filter((h) => !h.mission);
          // Re-applying after editing answers keeps each mission's id, so its history, level,
          // order and reminder settings survive.
          const old = new Map(get().habits.filter((h) => h.mission).map((h) => [h.mission!, h]));
          const made: Habit[] = plan.sections.filter((x) => x.status === 'accepted').flatMap((sec) => sec.actions.map((a) => ({
            ...old.get(a.id), id: old.get(a.id)?.id ?? uid(), title: a.title, detail: a.detail, minutes: a.minutes, mission: a.id, pillar: a.pillar, icon: a.icon, difficulty: a.difficulty, days: a.days, time: a.time, kind: 'build' as const, private: a.private, createdAt: old.get(a.id)?.createdAt ?? now,
          })));
          const books = plan.sections.flatMap((x) => (x.status === 'accepted' ? x.books : [])).map((b, i) => ({ bookId: b.id, status: (i === 0 ? 'reading' : 'want') as ReadingItem['status'], pagesRead: 0, notes: [] as string[] }));
          const morning = made.filter((h) => h.time < '09:00').map((h) => h.id);
          const night = made.filter((h) => h.time >= '20:30').map((h) => h.id);
          const routines: Routine[] = [];
          if (morning.length > 1) routines.push({ id: uid(), name: 'Morning routine', kind: 'morning', time: made.find((h) => h.id === morning[0])!.time, habitIds: morning });
          if (night.length > 1) routines.push({ id: uid(), name: 'Night routine', kind: 'night', time: '20:30', habitIds: night });
          set((s) => ({ habits: [...keep, ...made], routines, reading: [...books.filter((b) => !s.reading.some((r) => r.bookId === b.bookId)), ...s.reading], profile: { ...s.profile, onboarded: true } }));
        },

        logWorkout: (w) => {
          const today = dateKey();
          const log: WorkoutLog = { ...w, id: uid(), at: Date.now(), date: today };
          const prs = { ...get().prs };
          const newPrs: string[] = [];
          for (const st of w.sets) {
            const score = st.weight ? st.weight : st.reps;
            if (score > (prs[st.exercise] ?? 0)) { if (prs[st.exercise] !== undefined) newPrs.push(st.exercise); prs[st.exercise] = score; }
          }
          set((s) => ({ workouts: [log, ...s.workouts], prs }));
          unlock('first-workout');
          if (newPrs.length) unlock('pr');
          if (!markMission('workout')) award(XP.habit.hard, w.title, 'workout', `workout:${today}`, false, 'physical');
          if (newPrs.length) set((s) => ({ celebrations: [...s.celebrations, { type: 'pr', label: newPrs[0] }] }));
        },

        addBook: (bookId, status = 'want') => set((s) => (s.reading.some((r) => r.bookId === bookId) ? {} : { reading: [...s.reading, { bookId, status, pagesRead: 0, notes: [] }] })),
        logPages: (bookId, pages, total) => {
          const today = dateKey();
          const before = get().reading.find((r) => r.bookId === bookId);
          const after = Math.min(total, (before?.pagesRead ?? 0) + pages);
          const finished = after >= total && before?.status !== 'done';
          set((s) => ({ reading: s.reading.map((r) => (r.bookId === bookId ? { ...r, pagesRead: after, status: after >= total ? 'done' : 'reading' } : r)) }));
          if (pages > 0 && !markMission('read')) award(15, 'Reading session', 'reading', `read:${today}`, false, 'intellect');
          if (finished) { award(XP.milestone, 'Finished a book', 'milestone', `book:${bookId}`, true, 'intellect'); unlock('first-book'); }
          if (get().reading.reduce((a, r) => a + r.pagesRead, 0) >= 100) unlock('pages-100');
        },
        addNote: (bookId, note) => set((s) => ({ reading: s.reading.map((r) => (r.bookId === bookId ? { ...r, notes: [note, ...r.notes] } : r)) })),

        logFocus: (minutes, kind) => {
          const today = dateKey();
          set((s) => ({ focus: [...s.focus, { at: Date.now(), date: today, minutes, kind }] }));
          if (minutes < 15) return; // short sessions are logged but earn no XP
          const n = get().focus.filter((f) => f.date === today && f.minutes >= 15).length;
          if (n <= 3 && !markMission(kind === 'study' ? 'study' : 'focus')) award(XP.habit.medium, kind === 'study' ? 'Study session' : 'Focus session', 'focus', `focus:${today}:${n}`, false, kind === 'study' ? 'intellect' : 'discipline');
        },

        logMood: (m) => {
          const today = dateKey();
          set((s) => ({ moods: [...s.moods, { ...m, at: Date.now(), date: today }] }));
          if (!m.done) return;
          const n = get().moods.filter((x) => x.date === today && x.done).length;
          if (n <= 3) award(m.kind === 'comeback' ? 20 : 10, m.kind === 'comeback' ? 'Comeback action' : 'Reset action', 'reset', `reset:${today}:${n}`, false, m.kind === 'comeback' ? 'discipline' : 'mental');
        },

        addPhoto: (uri, note) => set((s) => ({ photos: [{ id: uid(), uri, note, date: dateKey() }, ...s.photos] })),
        removePhoto: (id) => set((s) => ({ photos: s.photos.filter((p) => p.id !== id) })),
        addPost: (text, kind) => set((s) => ({ posts: [{ id: uid(), at: Date.now(), text, kind }, ...s.posts] })),
        toggleGroup: (id) => set((s) => ({ groupIds: s.groupIds.includes(id) ? s.groupIds.filter((x) => x !== id) : [...s.groupIds, id] })),
        setSkill: (skill, step) => {
          const before = get().skills[skill] ?? 0;
          set((s) => ({ skills: { ...s.skills, [skill]: step } }));
          if (step > before) { award(XP.milestone, 'Skill step passed', 'milestone', `skill:${skill}:${step}`, true, 'physical'); unlock('skill-first'); }
        },
        editTask: (id, p) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === id && !t.done ? { ...t, ...p } : t)) })),
        skipToday: (habitId) => {
          const today = dateKey();
          if (isDone(get(), habitId, today)) return;
          set((s) => ({ skipped: { ...s.skipped, [habitId]: [...(s.skipped[habitId] ?? []), today] } }));
        },
        moveHabit: (habitId, dir, ids) => {
          const i = ids.indexOf(habitId);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= ids.length) return;
          const order = [...ids];
          [order[i], order[j]] = [order[j], order[i]];
          set((s) => ({ habits: s.habits.map((h) => (order.includes(h.id) ? { ...h, order: order.indexOf(h.id) } : h)) }));
        },
        dismissAdapt: (key) => set((s) => ({ adaptDismissed: [...s.adaptDismissed, key] })),
        startComeback: (date) => set({ comebackStart: date }),
        setCharacter: (p) => set((s) => ({ character: { ...s.character, ...p } })),
        dropToasts: () => set((s) => ({ celebrations: s.celebrations.filter((c) => c.type !== 'xp' && c.type !== 'accepted') })),
        acceptMission: (title) => set((s) => ({ celebrations: [...s.celebrations, { type: 'accepted', title }] })),
        openDay: (date, missions) => set((s) => (s.lastOpened === date ? {} : { lastOpened: date, celebrations: s.lastOpened && missions > 0 ? [...s.celebrations, { type: 'newDay', count: missions }] : s.celebrations })),
        startBoss: (id) => set((s) => ({ bosses: { ...s.bosses, [id]: { start: dateKey(), stage: 0 } } })),
        quitBoss: (id) => set((s) => { const b = { ...s.bosses }; if (!b[id]?.wonAt) delete b[id]; return { bosses: b }; }),
        passBossStage: (id) => set((s) => (s.bosses[id] && !s.bosses[id].wonAt ? { bosses: { ...s.bosses, [id]: { ...s.bosses[id], stage: s.bosses[id].stage + 1 } } } : {})),
        claimBoss: (id, xp, name) => {
          const run = get().bosses[id];
          if (!run || run.wonAt) return;
          set((s) => ({ bosses: { ...s.bosses, [id]: { ...run, wonAt: Date.now() } }, celebrations: [...s.celebrations, { type: 'boss', id }] }));
          award(xp, `Boss defeated: ${name}`, 'boss', `boss:${id}`, true);
          unlock('boss-first');
        },
        addSubtask: (taskId, title) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: [...(t.subtasks ?? []), { id: uid(), title, done: false }] } : t)) })),
        toggleSubtask: (taskId, subId) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId && !t.done ? { ...t, subtasks: (t.subtasks ?? []).map((x) => (x.id === subId ? { ...x, done: !x.done } : x)) } : t)) })),
        endComeback: () => { set({ comebackStart: null }); unlock('comeback-3'); },
        setPrefs: (p) => set((s) => ({ prefs: { ...s.prefs, ...p } })),

        correctHabit: (id, reason) => {
          const s = get();
          const today = dateKey();
          const h = s.habits.find((x) => x.id === id);
          if (!h || !isDone(s, id, today)) return;
          set({ completions: { ...s.completions, [id]: (s.completions[id] ?? []).filter((d) => d !== today) }, corrections: [{ at: Date.now(), ref: `habit:${id}:${today}`, label: h.title, reason }, ...s.corrections] });
          revoke(`habit:${id}:${today}`);
          if (h.routineId) revoke(`routine:${h.routineId}:${today}`);
        },
        correctTask: (id, reason) => {
          const s = get();
          const t = s.tasks.find((x) => x.id === id);
          if (!t || !t.done || t.date !== dateKey()) return;
          set({ tasks: s.tasks.map((x) => (x.id === id ? { ...x, done: false, doneAt: undefined, xpAwarded: 0 } : x)), corrections: [{ at: Date.now(), ref: `task:${id}`, label: t.title, reason }, ...s.corrections] });
          revoke(`task:${id}`);
        },
        rescheduleTask: (id, date) => {
          const t = get().tasks.find((x) => x.id === id);
          if (!t) return;
          // The original stays in history as missed-and-moved; the copy is a fresh task.
          set((s) => ({ tasks: [...s.tasks.map((x) => (x.id === id ? { ...x, movedTo: date } : x)), { ...t, id: uid(), date, done: false, doneAt: undefined, xpAwarded: undefined, movedTo: undefined, createdAt: Date.now() }] }));
        },
        updateHabit: (id, p) => set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, ...p } : h)) })),
        pauseDays: (days) => set((s) => ({ paused: [...new Set([...s.paused, ...Array.from({ length: days }, (_, i) => addDays(dateKey(), i))])] })),
        resume: () => set((s) => ({ paused: s.paused.filter((d) => d < dateKey()) })),
        addDayReflection: (r, date = dateKey()) => {
          const first = !get().dayReflections.some((x) => x.date === date);
          set((s) => ({ dayReflections: [{ ...r, date }, ...s.dayReflections.filter((x) => x.date !== date)] }));
          if (first) award(XP.reflection, 'Daily report', 'reflection', `report:${date}`, false, 'discipline');
        },
      };
    },
    {
      name: 'ascend-v1',
      version: 2,
      migrate: (persisted) => ({ ...initial, ...(persisted as object) }) as unknown as State & Actions,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => {
        const { celebrations: _c, ...rest } = s;
        return rest as unknown as State & Actions;
      },
    },
  ),
);

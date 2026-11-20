import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { IconName } from '@/components/icon';
import type { Faith } from '@/data/content';
import { addDays, dateKey, lastDays, weekday } from '@/lib/dates';
import {
  capAward,
  communityAccess,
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
  createdAt: number;
};

export type Task = { id: string; title: string; date: string; priority: Priority; time?: string; done: boolean; doneAt?: number; createdAt: number; goalId?: string; xpAwarded?: number };
export type Milestone = { id: string; title: string; done: boolean };
export type Goal = { id: string; title: string; pillar: Pillar; term: 'short' | 'long'; deadline: string; why?: string; milestones: Milestone[]; createdAt: number; completedAt?: number };
export type Routine = { id: string; name: string; kind: 'morning' | 'night' | 'gym' | 'study' | 'work' | 'custom'; time: string; habitIds: string[] };
export type XpEvent = { id: string; at: number; date: string; amount: number; label: string; source: string; ref?: string };
export type CheckIn = { date: string; completed: string; struggled: string; win: string; next: string };
export type Reflection = { id: string; date: string; kind: 'gratitude' | 'reflection'; text: string };
export type ArcRule = { id: string; text: string; pillar: Pillar; perWeek: number };
export type Arc = { challengeId: string; startDate: string; days: number; rules: ArcRule[]; signedAt?: number; why: string; shareWithGroup: boolean };

export type Celebration =
  | { type: 'xp'; amount: number; label: string }
  | { type: 'level'; level: number }
  | { type: 'rank'; rank: string }
  | { type: 'community'; name: string }
  | { type: 'achievement'; id: string };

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
};

type Actions = {
  setProfile: (p: Partial<Profile>) => void;
  finishOnboarding: (habits: Omit<Habit, 'id' | 'createdAt'>[]) => void;
  addHabit: (h: Omit<Habit, 'id' | 'createdAt'>) => string;
  removeHabit: (id: string) => void;
  toggleHabit: (id: string, date?: string) => void;
  addTask: (t: Pick<Task, 'title' | 'priority' | 'time' | 'goalId'> & { date?: string }) => void;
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
};

// ---- Derived helpers (pure) ----------------------------------------------------------
export const totalXp = (s: Pick<State, 'xp'>) => s.xp.reduce((a, e) => a + e.amount, 0);
export const xpOn = (s: Pick<State, 'xp'>, date: string) => s.xp.filter((e) => e.date === date).reduce((a, e) => a + e.amount, 0);
export const isScheduled = (h: Habit, date: string) => h.days.includes(weekday(date));
export const isDone = (s: Pick<State, 'completions'>, habitId: string, date: string) => (s.completions[habitId] ?? []).includes(date);

export function dayStats(s: Pick<State, 'habits' | 'completions' | 'recovered'>, date: string) {
  const planned = s.habits.filter((h) => isScheduled(h, date) && h.createdAt <= new Date(date + 'T23:59:59').getTime());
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
  const active = (d: string) => { const x = dayStats(s, d); return x.recovered || x.done > 0; };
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

// ---- Store ---------------------------------------------------------------------------
export const useApp = create<State & Actions>()(
  persist(
    (set, get) => {
      /** Award XP respecting the daily cap; queue level/rank/community celebrations. */
      const award = (amount: number, label: string, source: string, ref?: string, bonus = false) => {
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
        const rb = rankFromXp(before).rank;
        const ra = rankFromXp(after).rank;
        if (ra.id !== rb.id) {
          queue.push({ type: 'rank', rank: ra.name });
          const unlocked = communityAccess(after).find((c) => c.min === ra.min);
          if (unlocked && unlocked.min > 0) queue.push({ type: 'community', name: unlocked.name });
        }
        set({ xp: [...s.xp, { id: uid(), at: Date.now(), date: today, amount: granted, label, source, ref }], celebrations: [...s.celebrations, ...queue] });
        if (ra.id === 'rookie') unlock('rookie');
        if (ra.id === 'grinder') unlock('grinder');
        return granted;
      };
      const revoke = (ref: string) => set((s) => ({ xp: s.xp.filter((e) => e.ref !== ref || e.date !== dateKey()) }));
      const unlock = (id: string) => {
        if (get().achievements[id]) return;
        set((s) => ({ achievements: { ...s.achievements, [id]: Date.now() }, celebrations: [...s.celebrations, { type: 'achievement', id }] }));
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
          if (list.includes(date)) {
            set({ completions: { ...s.completions, [id]: list.filter((d) => d !== date) } });
            revoke(ref);
            revoke(`routine:${h.routineId}:${date}`);
            return;
          }
          set({ completions: { ...s.completions, [id]: [...list, date] } });
          if (date !== dateKey()) return; // past days: tracked, but no XP (prevents back-filling)
          award(XP.habit[h.difficulty], h.title, 'habit', ref);
          unlock('first-step');
          const after = get();
          const routine = after.routines.find((r) => r.habitIds.includes(id));
          if (routine && routine.habitIds.every((hid) => isDone(after, hid, date))) award(XP.routineComplete, `${routine.name} complete`, 'routine', `routine:${routine.id}:${date}`);
          const st = dayStats(after, date);
          if (st.planned > 0 && st.done === st.planned) unlock('full-day');
          const k = streak(after);
          if (k >= 7) unlock('week-strong');
          if (k >= 30) unlock('month-strong');
        },

        addTask: (t) => set((s) => ({ tasks: [...s.tasks, { id: uid(), title: t.title, priority: t.priority, time: t.time, goalId: t.goalId, date: t.date ?? dateKey(), done: false, createdAt: Date.now() }] })),
        toggleTask: (id) => {
          const s = get();
          const t = s.tasks.find((x) => x.id === id);
          if (!t) return;
          if (t.done) {
            set({ tasks: s.tasks.map((x) => (x.id === id ? { ...x, done: false, doneAt: undefined, xpAwarded: 0 } : x)) });
            revoke(`task:${id}`);
            return;
          }
          const rewardedToday = s.tasks.filter((x) => x.done && x.date === dateKey() && (x.xpAwarded ?? 0) > 0).length;
          const eligible = Date.now() - t.createdAt >= TASK_MIN_AGE_MS && rewardedToday < TASKS_WITH_XP_PER_DAY && t.date === dateKey();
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
      };
    },
    {
      name: 'ascend-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => {
        const { celebrations: _c, ...rest } = s;
        return rest as unknown as State & Actions;
      },
    },
  ),
);

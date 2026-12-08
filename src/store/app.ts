import { NavigationContext } from 'expo-router/react-navigation';
import { useCallback, useContext, useDebugValue, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { IconName } from '@/components/icon';
import { ACHIEVEMENTS, type Faith } from '@/data/content';
import { activeDays, FINDS } from '@/data/cosmetics';
import { PILLAR_STAT, STATS, type StatId } from '@/data/goals';
import { PATH_LEVELS, pathById, pathLevel, pathOfEvent, pathXpOf } from '@/data/paths';
import type { Assessment, Plan } from '@/lib/plan';
import type { PlanMeta, PlanRecord, PlanSetup } from '@/lib/plan-setup';
import { addDays, dateKey, daysBetween, lastDays } from '@/lib/dates';
import {
  ALL_DONE_XP,
  bestStreakOf,
  FREEZE_EVERY,
  FREEZE_MAX,
  freezableDay,
  HABIT_MIN_AGE_MS,
  HABITS_WITH_XP_PER_DAY,
  isActiveOn,
  MILESTONE_XP,
  MILESTONES,
  plannedOn,
  setOf,
  streakOf,
  totalDone,
} from '@/lib/habits';
import {
  canMark,
  challengeProgress,
  challengeXp,
  cleanDays,
  COMEBACK_XP,
  CONTROL_MILESTONES,
  currentRun,
  EMPTY_BREAKS,
  URGE_XP,
  URGE_XP_PER_DAY,
  type BadHabit,
  type BreakChallenge,
  type BreakState,
  type DayMark,
  type UrgeLog,
} from '@/lib/break-core';
import { removeMedia } from '@/lib/media';
import {
  applySetback,
  dueMilestones,
  editStart,
  EMPTY_QUIT,
  newTimer,
  quitText,
  type QuitLog,
  type QuitNotif,
  type QuitState,
  type QuitTimer,
} from '@/lib/quit-core';
import { online, postActivity } from '@/lib/social';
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
import { removeTestData } from '@/lib/test-data';
import { coalescedStorage } from '@/store/persist';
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
  // Habit tracker
  freq?: 'daily' | 'days' | 'weekly'; // weekly = flexible "N times a week"
  perWeek?: number;
  category?: string; // HABIT_CATEGORIES id
  color?: string;
  cue?: string; // when and where
  pauses?: { from: string; to?: string }[]; // paused ranges (date keys, `to` exclusive)
  archivedAt?: string; // date key
  bestStreak?: number; // best ever, kept even if the schedule changes
};

// ---- Transformation --------------------------------------------------------------------
/** "The Promise to My Future Self": a voluntary personal commitment, never a legal contract. */
export type PromiseDoc = {
  id: string;
  signedAt: number;
  startDate: string;
  days: number; // chosen duration: 30 / 90 / 180 / 365
  current: string; // my current situation
  vision: string; // who I want to become
  reasons: string;
  commitments: string[];
  message: string; // to my future self
  statement: string;
  name: string;
  signature: string; // SVG path data drawn with a finger
  renewalOf?: string;
};
export type ProofArea = 'body' | 'mind' | 'skills' | 'other';
export type PhotoAngle = 'front' | 'side' | 'back' | 'face';
/** One piece of evidence. Media lives in private app storage; private unless the user chooses. */
export type Proof = {
  id: string;
  date: string;
  at: number;
  kind: 'photo' | 'video' | 'note' | 'number' | 'journal';
  area: ProofArea;
  uri?: string;
  text?: string;
  value?: number;
  unit?: string;
  habitId?: string;
  angle?: PhotoAngle;
  visibility: 'private' | 'friends';
};
export type Measurement = { id: string; date: string; weight?: number; waist?: number; chest?: number; arms?: number; hips?: number; unit: 'metric' | 'imperial' };
export type Letter = { id: string; writtenAt: number; writtenOn: string; openOn: string; text: string; photos: string[]; openedAt?: number; snapshot: { streak: number; best: number; checkIns: number; books: number; xp: number } };
export type MorningCheck = { at: number; mood: number; mission: string; keptYesterday: 'yes' | 'partly' | 'no'; grateful?: string };
export type EveningCheck = { at: number; accomplished: string; improve: string; effort: number };
export type WeeklyReview = { week: string; at: number; priorities: string[]; note?: string; stats: { habits: number; planned: number; proofs: number; achievements: number; xp: number; best: number } };

/** One check-in record: when it really happened, when it was logged, and an optional note. */
export type HabitLog = { at: number; loggedAt: number; note?: string; late?: boolean; xp?: number };

export type TaskCategory = 'personal' | 'work' | 'school' | 'shopping' | 'appointment' | 'errand';
/** Everyday tasks (shopping, appointments…) never earn XP; only goal steps do. */
export type Task = { id: string; title: string; date: string; priority: Priority; time?: string; done: boolean; doneAt?: number; createdAt: number; goalId?: string; xpAwarded?: number; category?: TaskCategory; note?: string; movedTo?: string; subtasks?: { id: string; title: string; done: boolean }[] };
export type Milestone = { id: string; title: string; done: boolean };
export type Goal = { id: string; title: string; pillar: Pillar; term: 'short' | 'long'; deadline: string; why?: string; milestones: Milestone[]; createdAt: number; completedAt?: number; planId?: string };
export type Routine = { id: string; name: string; kind: 'morning' | 'night' | 'gym' | 'study' | 'work' | 'custom'; time: string; habitIds: string[]; fromPlan?: boolean };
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
// ---- Notifications -----------------------------------------------------------------------
export type NotiCat = 'tasks' | 'streaks' | 'motivation' | 'progress' | 'community' | 'rankings' | 'premium';
/** One entry in the in-app notification centre. `key` de-duplicates; `group` entries count repeats. */
export type Noti = { id: string; key: string; cat: NotiCat; title: string; body: string; href: string; at: number; read: boolean; count?: number };
export type NotifSettings = {
  cats: Record<NotiCat, boolean>;
  community: { messages: boolean; friends: boolean; milestones: boolean; guild: boolean; challenges: boolean };
  frequency: 'light' | 'balanced' | 'full';
  morning: string; // HH:mm
  tasks: string;
  evening: string;
  cutoff: string; // last-call streak reminder
  commitment: 'off' | 'daily' | 'sometimes';
  commitmentTime: string;
  smart: boolean; // learn reminder times from when you actually complete habits
  pausedUntil: number | null; // ms timestamp
};
export const DEFAULT_NOTIF: NotifSettings = {
  cats: { tasks: true, streaks: true, motivation: true, progress: true, community: true, rankings: true, premium: false },
  community: { messages: true, friends: true, milestones: true, guild: true, challenges: true },
  frequency: 'balanced',
  morning: '07:30',
  tasks: '15:00',
  evening: '20:30',
  cutoff: '21:30',
  commitment: 'sometimes',
  commitmentTime: '08:30',
  smart: true,
  pausedUntil: null,
};

export type Prefs = { haptics?: boolean; sound: boolean; /** 0–1; missing on older saves (see soundVolume()). */ soundVolume?: number; reduceCelebrations: boolean; tone: Tone; quotes: boolean; quietStart: string; quietEnd: string; notify: Record<string, boolean>; home: Record<string, boolean> };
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
  /** A cosmetic found by showing up (src/data/cosmetics.ts FINDS). */
  | { type: 'find'; id: string }
  | { type: 'pr'; label: string }
  | { type: 'allDone' }
  | { type: 'boss'; id: string }
  | { type: 'path'; id: string; level: number }
  | { type: 'accepted'; title: string }
  | { type: 'newDay'; count: number }
  | { type: 'undo'; title: string; xp: number }
  | { type: 'streak'; habitId: string; title: string; days: number; unit: 'day' | 'week'; xp: number };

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
  /** Mirror of the server entitlement (src/lib/billing.ts) in store builds; never the source of truth. */
  premium: null | { plan: 'monthly' | 'annual'; since: number; renews: string; willRenew?: boolean };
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
  /** Finds already revealed (cosmetic id → when), so undo and redo never reveal one twice. */
  found: Record<string, number>;
  recovered: string[]; // date keys recovered with a comeback mission
  checkIns: CheckIn[];
  reflections: Reflection[];
  arc: Arc | null;
  weeklyChallengeJoined: boolean;
  celebrations: Celebration[];
  assessment: Assessment | null;
  /** The active development plan (separate from onboarding: see src/lib/plan-setup.ts). */
  plan: (Plan & PlanMeta) | null;
  /** "Create / edit my plan" answers while the setup is open; saved so it resumes after closing the app. */
  planSetup: PlanSetup | null;
  /** Earlier plans, kept for history. Their habits, goals and XP are never deleted. */
  planHistory: PlanRecord[];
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
  adaptDismissed: string[]; // adaptive suggestions the user said no to
  comebackStart: string | null; // first day back after 3+ missed days
  character: { title: string; frame: string; background: string; effect: string; character?: string; animation?: string };
  bosses: Record<string, { start: string; stage: number; wonAt?: number }>;
  lastOpened: string | null; // last day the dashboard was opened (for the daily refresh moment)
  habitLogs: Record<string, HabitLog>; // `${habitId}:${date}` -> record
  frozen: Record<string, string[]>; // habitId -> days covered by a streak freeze
  freezeBank: number;
  freezeLog: string[]; // refs of freezes earned, so each is earned once
  promises: PromiseDoc[]; // oldest first; the last one is the active promise
  proofs: Proof[];
  measurements: Measurement[];
  letters: Letter[];
  daily: Record<string, { morning?: MorningCheck; evening?: EveningCheck }>;
  reviews: WeeklyReview[];
  inbox: Noti[]; // newest first
  notif: NotifSettings;
  notifMeta: { lastPlace?: number; lastLeague?: string; lastPromo?: number; seen: string[] }; // change detection
  breaks: BreakState; // Break Bad Habits: private, device-only unless the backup is end-to-end encrypted
  quit: QuitState; // Quit Counter: private like `breaks`; timers and milestones also go to RLS-protected tables when signed in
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
  /** `byUser`: created by the person themself (not from a plan or template), which earns "First Habit". */
  addHabit: (h: Omit<Habit, 'id' | 'createdAt'>, opts?: { byUser?: boolean }) => string;
  removeHabit: (id: string) => void;
  toggleHabit: (id: string, date?: string, opts?: { at?: number; note?: string }) => void;
  /**
   * One-tap undo of *today's* check-in (a mistaken tap). Same path as a correction: the completion,
   * its XP (habit, streak bonus, daily bonus, routine) and its note go, and the undo is recorded in
   * the corrections history. Never touches earlier days; returns false when there's nothing to undo.
   */
  undoHabit: (id: string) => boolean;
  /** Edit an existing check-in's time or note (today or yesterday). */
  editHabitLog: (id: string, date: string, p: { at?: number; note?: string }) => void;
  pauseHabit: (id: string) => void;
  resumeHabit: (id: string) => void;
  archiveHabit: (id: string) => void;
  unarchiveHabit: (id: string) => void;
  useFreeze: (id: string, date: string) => boolean;
  signPromise: (p: Omit<PromiseDoc, 'id' | 'signedAt'>) => void;
  addProof: (p: Omit<Proof, 'id' | 'at' | 'date'> & { date?: string }) => string;
  updateProof: (id: string, p: Partial<Pick<Proof, 'text' | 'visibility' | 'area'>>) => void;
  removeProof: (id: string) => void;
  addMeasurement: (m: Omit<Measurement, 'id' | 'date'>) => void;
  removeMeasurement: (id: string) => void;
  writeLetter: (l: Pick<Letter, 'text' | 'photos' | 'openOn'>) => string;
  openLetter: (id: string) => void;
  removeLetter: (id: string) => void;
  checkMorning: (m: Omit<MorningCheck, 'at'>) => void;
  checkEvening: (e: Omit<EveningCheck, 'at'>) => void;
  submitReview: (r: Omit<WeeklyReview, 'at'>) => void;
  /** Deletes every transformation photo, video, entry, letter and measurement. */
  wipeTransformation: () => void;
  /** Add (or group/refresh) a notification-centre entry. Same key = no duplicate. */
  notify: (n: Omit<Noti, 'id' | 'at' | 'read'> & { group?: boolean; at?: number }) => void;
  markRead: (id: string) => void;
  markAllRead: (cat?: NotiCat) => void;
  clearInbox: () => void;
  setNotif: (p: Partial<NotifSettings>) => void;
  setNotifMeta: (p: Partial<State['notifMeta']>) => void;
  // ---- Break Bad Habits ----
  addBadHabit: (h: Omit<BadHabit, 'id' | 'createdAt' | 'startDate'>) => string;
  updateBadHabit: (id: string, p: Partial<Pick<BadHabit, 'title' | 'goal' | 'limit' | 'why' | 'replacements' | 'icon'>>) => void;
  archiveBadHabit: (id: string, archived: boolean) => void;
  /** Deletes the habit and every record about it (days, urges, notes, challenges). */
  deleteBadHabit: (id: string) => void;
  /** Honest daily check-in. A recorded setback can't be turned back into a success. */
  markBreakDay: (id: string, date: string, mark: DayMark) => boolean;
  /** Urge tool or setback log. A setback also records the day as a setback. */
  logBreak: (l: Omit<UrgeLog, 'id' | 'at' | 'date'> & { date?: string }) => string;
  deleteBreakLog: (id: string) => void;
  startBreakChallenge: (c: Pick<BreakChallenge, 'habitId' | 'title' | 'days' | 'template'>) => string | null;
  restartBreakChallenge: (id: string) => void;
  removeBreakChallenge: (id: string) => void;
  linkBreakChallenge: (id: string, eventId: string) => void;
  /** Deletes every Break Bad Habits record on this device. */
  wipeBreaks: () => void;
  // ---- Quit Counter ----
  addQuit: (p: Omit<Parameters<typeof newTimer>[0], 'id' | 'now'>) => string;
  updateQuit: (id: string, p: Partial<Pick<QuitTimer, 'title' | 'goal' | 'limit' | 'money' | 'usage' | 'customMilestones' | 'plan' | 'safetyAck'>>) => void;
  /** Move the start (never into the future). Backdated time earns badges, not XP. */
  setQuitStart: (id: string, startedAt: number) => void;
  /** Record a setback honestly; `restart` ends the current period and starts a new one. History stays. */
  quitSetback: (id: string, l: Pick<QuitLog, 'trigger' | 'note'> & { at?: number; restart: boolean }) => string | null;
  /** A craving handled (or not) with the urge tool. */
  logQuitCraving: (id: string, l: Omit<QuitLog, 'id' | 'at' | 'date' | 'habitId' | 'kind'>) => string | null;
  deleteQuitLog: (id: string, logId: string) => void;
  logQuitUse: (id: string, amount: number) => void;
  addQuitNote: (id: string, text: string, mood?: number) => void;
  deleteQuitNote: (id: string, noteId: string) => void;
  archiveQuit: (id: string, archived: boolean) => void;
  deleteQuit: (id: string) => void;
  markQuitSeen: (id: string, hours: number[]) => void;
  /** Record milestones reached since the last check (once each, ever) and pay their XP once. */
  checkQuitMilestones: (now?: number) => { timerId: string; hours: number }[];
  setQuitNotif: (p: Partial<QuitNotif>) => void;
  setQuitCloud: (on: boolean) => void;
  wipeQuit: () => void;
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
  setPremium: (plan: 'monthly' | 'annual' | null, server?: { since: number; renews: string; willRenew: boolean }) => void;
  popCelebration: () => void;
  resetAll: () => void;
  setAssessment: (a: Assessment) => void;
  setPlan: (p: Plan & PlanMeta) => void;
  applyPlan: () => void;
  setPlanSetup: (p: PlanSetup | null) => void;
  /** Activate a reviewed plan. 'edit' updates the current plan in place; 'new' starts a fresh one. */
  activatePlan: (plan: Plan & PlanMeta, mode: 'edit' | 'new', assessment: Assessment) => void;
  pausePlan: () => void;
  resumePlan: () => void;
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
  correctHabit: (id: string, reason: string, date?: string) => void;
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
  found: {},
  recovered: [],
  checkIns: [],
  reflections: [],
  arc: null,
  weeklyChallengeJoined: false,
  celebrations: [],
  assessment: null,
  plan: null,
  planSetup: null,
  planHistory: [],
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
  character: { title: 't-initiate', frame: 'frame-plain', background: 'bg-night', effect: 'fx-none', character: 'char-kael', animation: 'anim-breath' },
  bosses: {},
  lastOpened: null,
  habitLogs: {},
  frozen: {},
  freezeBank: 0,
  freezeLog: [],
  promises: [],
  proofs: [],
  measurements: [],
  letters: [],
  daily: {},
  reviews: [],
  inbox: [],
  notif: DEFAULT_NOTIF,
  notifMeta: { seen: [] },
  breaks: EMPTY_BREAKS,
  quit: EMPTY_QUIT,
  prefs: { sound: true, reduceCelebrations: false, tone: 'direct', quotes: true, quietStart: '22:30', quietEnd: '07:00', notify: { missions: true, group: true, level: true, challenge: true, friends: false, reading: true }, home: { missions: true, workout: true, progress: true, goals: true, community: true } },
};

// ---- Derived helpers (pure) ----------------------------------------------------------
export const totalXp = (s: Pick<State, 'xp'>) => s.xp.reduce((a, e) => a + e.amount, 0);
/** Rank with all its requirements: XP, achievements unlocked and best streak. */
export const rankOf = (s: Pick<State, 'xp' | 'achievements' | 'bestStreak'>) => rankFromXp(totalXp(s), Object.keys(s.achievements).length, s.bestStreak);
export const xpOn = (s: Pick<State, 'xp'>, date: string) => s.xp.filter((e) => e.date === date).reduce((a, e) => a + e.amount, 0);
/**
 * What checking off `h` today would pay right now, by the same rules toggleHabit uses (new-habit wait,
 * per-day habit limit, daily cap). Shown on the quest before it is done, so the reward is never a guess.
 */
export function habitXpNow(s: Pick<State, 'xp'>, h: Pick<Habit, 'difficulty' | 'mission' | 'createdAt'>, now = Date.now()) {
  const today = dateKey();
  if (!h.mission && now - h.createdAt < HABIT_MIN_AGE_MS) return 0;
  if (s.xp.filter((e) => e.source === 'habit' && e.date === today && e.amount > 0).length >= HABITS_WITH_XP_PER_DAY) return 0;
  return capAward(xpOn(s, today), XP.habit[h.difficulty]);
}

/**
 * Has this person already been introduced to ASCEND? True once onboarding is done — and for anyone
 * who already has habits (older accounts), so existing users are never sent through it again.
 * (Not "has a plan": first-time onboarding creates its starter plan one screen before it finishes.)
 */
export const hasOnboarded = (s: { profile: { onboarded: boolean }; habits: unknown[] }) => s.profile.onboarded || s.habits.length > 0;

/** Planned on that date: fixed-day habits that are active (not paused, archived or not yet created). */
export const isScheduled = (h: Habit, date: string) => plannedOn(h, date);
export const isDone = (s: Pick<State, 'completions'>, habitId: string, date: string) => setOf(s.completions[habitId]).has(date);

export const isSkipped = (s: { skipped?: Record<string, string[]> }, habitId: string, date: string) => setOf(s.skipped?.[habitId]).has(date);

export function dayStats(s: Pick<State, 'habits' | 'completions' | 'recovered'> & { paused?: string[]; skipped?: Record<string, string[]> }, date: string) {
  if (setOf(s.paused).has(date)) return { planned: 0, done: 0, recovered: false, paused: true };
  const endOfDay = new Date(date + 'T23:59:59').getTime();
  let planned = 0;
  let done = 0;
  for (const h of s.habits) {
    if (h.createdAt > endOfDay || !isScheduled(h, date) || isSkipped(s, h.id, date)) continue;
    planned++;
    if (isDone(s, h.id, date)) done++;
  }
  const recovered = setOf(s.recovered).has(date);
  return { planned, done: recovered ? planned : done, recovered };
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
  const paused = setOf((s as { paused?: string[] }).paused);
  const active = (d: string) => { const x = dayStats(s, d); return x.recovered || x.done > 0 || paused.has(d); };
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
const appStore = create<State & Actions>()(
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
        if (la > lb) {
          queue.push({ type: 'level', level: la });
          setTimeout(() => get().notify({ key: `level:${la}`, cat: 'progress', title: `Level ${la} reached`, body: `${after.toLocaleString('en-US')} XP in total. ${levelFromXp(after).toNext} XP to level ${la + 1}.`, href: '/character' }), 0);
        }
        const achieved = Object.keys(s.achievements).length;
        const rb = rankFromXp(before, achieved, s.bestStreak).rank;
        const ra = rankFromXp(after, achieved, s.bestStreak).rank;
        if (ra.id !== rb.id) {
          queue.push({ type: 'rank', rank: ra.name });
          setTimeout(() => get().notify({ key: `rank:${ra.id}`, cat: 'rankings', title: `Promoted to ${ra.name}`, body: 'Your rank went up. See what the next one needs.', href: '/rank' }), 0);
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
        // A find: the first XP of a day can make it the 7th, 21st, 50th or 100th active day.
        const found: Record<string, number> = {};
        if (!s.xp.some((e) => e.date === today && e.amount > 0)) {
          const days = activeDays(s.xp) + 1;
          // Only the find made today is revealed; older ones (a save from before finds, a restore) are
          // recorded quietly, so nobody gets a pile of pop-ups at once.
          for (const f of FINDS) {
            if (days < f.unlock.count || s.found?.[f.id]) continue;
            found[f.id] = Date.now();
            if (days === f.unlock.count) queue.push({ type: 'find', id: f.id });
          }
        }
        set({ xp: [...s.xp, ev], found: { ...s.found, ...found }, celebrations: [...s.celebrations, ...(s.prefs.reduceCelebrations ? queue.filter((q) => q.type !== 'xp') : queue)] });
        for (const c of queue) {
          if (c.type !== 'find') continue;
          const f = FINDS.find((x) => x.id === c.id)!;
          const id = f.id;
          setTimeout(() => get().notify({ key: `find:${id}`, cat: 'progress', title: `You found: ${f.name}`, body: `Active day ${f.unlock.count}. It’s in your wardrobe.`, href: '/character' }), 0);
        }
        if (node) unlock(node);
        if (la >= 2) unlock('first-level');
        if (ra.id === 'rookie') unlock('rookie');
        if (ra.id === 'grinder') unlock('grinder');
        return granted;
      };
      const revoke = (ref: string) => set((s) => ({ xp: s.xp.filter((e) => e.ref !== ref || e.date !== dateKey()) }));
      const revokePrefix = (prefix: string) => set((s) => ({ xp: s.xp.filter((e) => !e.ref?.startsWith(prefix) || e.date !== dateKey()) }));
      const unlock = (id: string) => {
        if (get().achievements[id]) return;
        set((s) => ({ achievements: { ...s.achievements, [id]: Date.now() }, celebrations: [...s.celebrations, { type: 'achievement', id }] }));
        const a = ACHIEVEMENTS.find((x) => x.id === id);
        if (a) get().notify({ key: `ach:${id}`, cat: 'progress', title: `Achievement unlocked: ${a.name}`, body: a.detail, href: '/achievements' });
      };

      const setQuit = (id: string, fn: (t: QuitTimer) => QuitTimer) => set((s) => ({ quit: { ...s.quit, timers: s.quit.timers.map((t) => (t.id === id ? fn(t) : t)) } }));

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

        addHabit: (h, opts) => { const id = uid(); set((s) => ({ habits: [...s.habits, { ...h, id, createdAt: Date.now() }] })); if (opts?.byUser) unlock('first-habit'); return id; },
        removeHabit: (id) => set((s) => ({ habits: s.habits.filter((h) => h.id !== id), routines: s.routines.map((r) => ({ ...r, habitIds: r.habitIds.filter((x) => x !== id) })) })),

        toggleHabit: (id, date = dateKey(), opts = {}) => {
          const s = get();
          const h = s.habits.find((x) => x.id === id);
          if (!h) return;
          const today = dateKey();
          const late = date === addDays(today, -1);
          const list = s.completions[id] ?? [];
          // Completions are locked: no unticking (use correctHabit). Today can be recorded, and
          // yesterday once ("forgot to log") at half XP. Nothing older: history stays real.
          if (list.includes(date) || (date !== today && !late) || !isActiveOn(h, date) || s.paused.includes(date)) return;
          const now = Date.now();
          const at = Math.min(now, opts.at ?? (late ? new Date(`${date}T${h.time || '12:00'}:00`).getTime() : now));
          set({ completions: { ...s.completions, [id]: [...list, date] }, completedAt: { ...s.completedAt, [`${id}:${date}`]: at } });

          // XP rewards consistency, not volume: a new habit must exist 10 minutes first, only the
          // first few check-ins a day pay, late logs pay half, and the daily cap still applies.
          const rewardedToday = s.xp.filter((e) => e.source === 'habit' && e.date === today && e.amount > 0).length;
          const fresh = !h.mission && now - h.createdAt < HABIT_MIN_AGE_MS;
          const base = XP.habit[h.difficulty];
          const amount = fresh || rewardedToday >= HABITS_WITH_XP_PER_DAY ? 0 : late ? Math.round(base / 2) : base;
          const granted = amount > 0 ? award(amount, late ? `${h.title} (logged late)` : h.title, 'habit', `habit:${id}:${date}`, false, PILLAR_STAT[h.pillar]) : 0;
          set((x) => ({ habitLogs: { ...x.habitLogs, [`${id}:${date}`]: { at, loggedAt: now, note: opts.note?.trim() || undefined, late: late || undefined, xp: granted } } }));
          unlock('first-step');

          const after = get();
          if (!late) {
            const routine = after.routines.find((r) => r.habitIds.includes(id));
            if (routine && routine.habitIds.every((hid) => isDone(after, hid, date))) award(XP.routineComplete, `${routine.name} complete`, 'routine', `routine:${routine.id}:${date}`);
            const st = dayStats(after, date);
            if (st.planned > 0 && st.done === st.planned) {
              unlock('full-day');
              // Daily completion reward: needs 2+ scheduled habits so one easy habit can't farm it.
              if (st.planned >= 2 && !after.xp.some((e) => e.ref === `allhabits:${date}`)) award(ALL_DONE_XP, 'Every habit done today', 'habit-day', `allhabits:${date}`);
              set((x) => ({ celebrations: [...x.celebrations, { type: 'allDone' }] }));
            }
          }

          // Per-habit streak milestones: bonus XP once per streak run, and a moment worth seeing.
          const hk = streakOf(h, get(), today);
          const best = bestStreakOf(h, get(), today);
          const prevBest = h.bestStreak ?? 0;
          if (best > prevBest) set((x) => ({ habits: x.habits.map((y) => (y.id === id ? { ...y, bestStreak: best } : y)) }));
          const weekMs = hk.unit === 'week' ? ({ 4: 40, 12: 100, 52: 300 } as Record<number, number>)[hk.count] : undefined;
          const isMs = hk.unit === 'day' ? (MILESTONES as readonly number[]).includes(hk.count) : !!weekMs;
          const msRef = `streak:${id}:${hk.unit === 'week' ? 'w' : ''}${hk.count}:${hk.start}`;
          if (isMs && !get().xp.some((e) => e.ref === msRef) && !get().celebrations.some((c) => c.type === 'streak' && c.habitId === id)) {
            const bonus = award(hk.unit === 'day' ? MILESTONE_XP[hk.count] : weekMs!, `${hk.count}-${hk.unit} streak: ${h.title}`, 'streak', msRef, true, PILLAR_STAT[h.pillar]);
            set((x) => ({ celebrations: [...x.celebrations, { type: 'streak', habitId: id, title: h.title, days: hk.count, unit: hk.unit, xp: bonus }] }));
            const nm = hk.unit === 'day' ? (MILESTONES as readonly number[]).find((m) => m > hk.count) : null;
            get().notify({ key: msRef, cat: 'streaks', title: `${hk.count}-${hk.unit} streak: ${h.title}`, body: `${bonus ? `+${bonus} bonus XP. ` : ''}${nm ? `Next milestone: ${nm} days.` : 'Keep it going.'}`, href: `/habit/${id}` });
            if (!h.private && online()) postActivity('streak', `Hit a ${hk.count}-${hk.unit} streak on “${h.title}”.`).catch(() => {});
          }
          if (hk.unit === 'day') {
            if (hk.count === 3 && prevBest >= 3 && totalDone(h, get()) > 3) unlock('back-on-it');
            if (hk.count >= 3) unlock('streak-3');
            if (hk.count >= 7) unlock('streak-7');
            if (hk.count >= 14) unlock('streak-14');
            if (hk.count >= 21) unlock('streak-21');
            if (hk.count >= 30) unlock('streak-30');
            if (hk.count >= 180) unlock('streak-180');
            if (hk.count >= 60) unlock('streak-60');
            if (hk.count >= 90) unlock('streak-90');
            if (hk.count >= 365) unlock('streak-365');
            // Streak freezes: one earned per 7 days of streak, banked up to 2.
            if (hk.count > 0 && hk.count % FREEZE_EVERY === 0) {
              const ref = `${id}:${hk.count}:${hk.start}`;
              if (!get().freezeLog.includes(ref)) set((x) => ({ freezeLog: [...x.freezeLog, ref], freezeBank: Math.min(FREEZE_MAX, x.freezeBank + 1) }));
            }
          }
          if (totalDone(h, get()) >= 30) unlock('habit-30');
          if (Object.values(get().completions).reduce((a, l) => a + l.length, 0) >= 100) unlock('habit-100');
          const wk = lastDays(7).map((d) => dayStats(get(), d));
          if (wk.filter((x) => x.planned > 0).length >= 5 && wk.every((x) => x.planned === 0 || x.done === x.planned)) unlock('perfect-week');

          const k = streak(get());
          if (k > get().bestStreak) set({ bestStreak: k });
          if (k >= 3) unlock('three-days');
          if (k >= 7) unlock('week-strong');
          if (k >= 30) unlock('month-strong');
        },

        undoHabit: (id) => {
          const today = dateKey();
          const s = get();
          const h = s.habits.find((x) => x.id === id);
          if (!h || !isDone(s, id, today)) return false;
          const xpBefore = totalXp(s);
          get().correctHabit(id, 'Undone with a tap', today);
          if (isDone(get(), id, today)) return false;
          const removed = xpBefore - totalXp(get());
          // Drop toasts still queued for this check-in, then say clearly what happened.
          set((x) => ({ celebrations: [...x.celebrations.filter((c) => !(c.type === 'xp' && c.label.startsWith(h.title)) && !(c.type === 'allDone') && !(c.type === 'streak' && c.habitId === id)), { type: 'undo', title: h.title, xp: removed }] }));
          return true;
        },

        editHabitLog: (id, date, p) => {
          const key = `${id}:${date}`;
          const s = get();
          if (!isDone(s, id, date) || date < addDays(dateKey(), -1)) return;
          const cur = s.habitLogs[key] ?? { at: s.completedAt[key] ?? Date.now(), loggedAt: s.completedAt[key] ?? Date.now() };
          const at = p.at !== undefined ? Math.min(Date.now(), p.at) : cur.at;
          set({ habitLogs: { ...s.habitLogs, [key]: { ...cur, at, note: p.note !== undefined ? p.note.trim() || undefined : cur.note } }, completedAt: { ...s.completedAt, [key]: at } });
        },
        pauseHabit: (id) => set((s) => ({ habits: s.habits.map((h) => (h.id === id && !(h.pauses ?? []).some((p) => !p.to) ? { ...h, pauses: [...(h.pauses ?? []), { from: dateKey() }] } : h)) })),
        resumeHabit: (id) => set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, pauses: (h.pauses ?? []).map((p) => (p.to ? p : { ...p, to: dateKey() })).filter((p) => p.from !== p.to) } : h)) })),
        archiveHabit: (id) => set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, archivedAt: dateKey() } : h)), routines: s.routines.map((r) => ({ ...r, habitIds: r.habitIds.filter((x) => x !== id) })) })),
        // The archived stretch becomes a pause, so restoring a habit never creates "missed" days.
        unarchiveHabit: (id) => set((s) => ({ habits: s.habits.map((h) => (h.id === id && h.archivedAt ? { ...h, archivedAt: undefined, pauses: h.archivedAt < dateKey() ? [...(h.pauses ?? []), { from: h.archivedAt, to: dateKey() }] : h.pauses } : h)) })),
        // ---- Transformation ----------------------------------------------------------
        signPromise: (p) => {
          const first = get().promises.length === 0;
          set((s) => ({ promises: [...s.promises, { ...p, id: uid(), signedAt: Date.now() }] }));
          unlock('the-promise');
          if (first) award(50, 'Signed my promise', 'milestone', 'promise:first', true, 'discipline');
          else award(30, 'Renewed my promise', 'milestone', `promise:renew:${dateKey()}`, true, 'discipline');
        },
        // Proof earns no XP: rewards come from real consistency, not from the number of uploads.
        addProof: (p) => {
          const id = uid();
          const date = p.date ?? dateKey();
          set((s) => ({ proofs: [{ ...p, id, date, at: Date.now() }, ...s.proofs] }));
          const h = p.habitId ? get().habits.find((x) => x.id === p.habitId) : undefined;
          if (p.visibility === 'friends' && online() && !h?.private) {
            // Only words are shared; photos and videos never leave the device.
            const what = p.kind === 'number' ? `${p.value} ${p.unit ?? ''}`.trim() : p.text?.slice(0, 80);
            postActivity('proof', `Showed their work${h ? ` on “${h.title}”` : ''}${what ? `: ${what}` : '.'}`).catch(() => {});
          }
          if (get().proofs.length === 1) unlock('first-proof');
          return id;
        },
        updateProof: (id, p) => set((s) => ({ proofs: s.proofs.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
        removeProof: (id) => {
          const pr = get().proofs.find((x) => x.id === id);
          removeMedia(pr?.uri);
          set((s) => ({ proofs: s.proofs.filter((x) => x.id !== id) }));
        },
        addMeasurement: (m) => set((s) => ({ measurements: [{ ...m, id: uid(), date: dateKey() }, ...s.measurements.filter((x) => x.date !== dateKey())] })),
        removeMeasurement: (id) => set((s) => ({ measurements: s.measurements.filter((x) => x.id !== id) })),
        writeLetter: (l) => {
          const s = get();
          const id = uid();
          const snapshot = { streak: streak(s), best: s.bestStreak, checkIns: Object.values(s.completions).reduce((a, x) => a + x.length, 0), books: s.reading.filter((r) => r.status === 'done').length, xp: totalXp(s) };
          set({ letters: [...s.letters, { ...l, id, writtenAt: Date.now(), writtenOn: dateKey(), snapshot }] });
          return id;
        },
        openLetter: (id) => {
          const l = get().letters.find((x) => x.id === id);
          if (!l || l.openedAt || l.openOn > dateKey()) return;
          set((s) => ({ letters: s.letters.map((x) => (x.id === id ? { ...x, openedAt: Date.now() } : x)) }));
          unlock('letter-opened');
        },
        removeLetter: (id) => {
          const l = get().letters.find((x) => x.id === id);
          l?.photos.forEach((u) => removeMedia(u));
          set((s) => ({ letters: s.letters.filter((x) => x.id !== id) }));
        },
        checkMorning: (m) => {
          const today = dateKey();
          const had = !!get().daily[today]?.morning;
          set((s) => ({ daily: { ...s.daily, [today]: { ...s.daily[today], morning: { ...m, at: Date.now() } } } }));
          if (!had) award(5, 'Morning check-in', 'checkin', `morning:${today}`, false, 'discipline');
        },
        checkEvening: (e) => {
          const today = dateKey();
          const had = !!get().daily[today]?.evening;
          set((s) => ({ daily: { ...s.daily, [today]: { ...s.daily[today], evening: { ...e, at: Date.now() } } } }));
          if (!had) award(10, 'Evening check-in', 'checkin', `evening:${today}`, false, 'discipline');
          // Seven days kept since signing the promise.
          const p = get().promises.at(-1);
          if (p) {
            const days = lastDays(7);
            if (days[0] >= p.startDate && days.every((d) => get().daily[d]?.evening || dayStats(get(), d).done > 0)) unlock('seven-kept');
            if (daysBetween(p.startDate, today) + 1 >= p.days && [30, 90, 180, 365].includes(p.days)) unlock(`promise-${p.days}`);
          }
        },
        submitReview: (r) => {
          const first = !get().reviews.some((x) => x.week === r.week);
          set((s) => ({ reviews: [...s.reviews.filter((x) => x.week !== r.week), { ...r, at: Date.now() }] }));
          if (first) { award(30, 'Weekly review', 'reflection', `review:${r.week}`, true, 'discipline'); unlock('weekly-review'); }
        },
        notify: (n) => set((s) => {
          if (s.notif.cats[n.cat] === false) return {};
          const ex = s.inbox.find((x) => x.key === n.key);
          if (ex && !n.group) return {};
          const at = n.at ?? Date.now();
          const item: Noti = ex
            ? { ...ex, title: n.title, body: n.body, at, read: false, count: (ex.count ?? 1) + 1 }
            : { id: uid(), key: n.key, cat: n.cat, title: n.title, body: n.body, href: n.href, at, read: false };
          return { inbox: [item, ...s.inbox.filter((x) => x.key !== n.key)].slice(0, 150) };
        }),
        markRead: (id) => set((s) => ({ inbox: s.inbox.map((x) => (x.id === id ? { ...x, read: true } : x)) })),
        markAllRead: (cat) => set((s) => ({ inbox: s.inbox.map((x) => (!cat || x.cat === cat ? { ...x, read: true } : x)) })),
        clearInbox: () => set({ inbox: [] }),
        setNotif: (p) => set((s) => ({ notif: { ...s.notif, ...p } })),
        setNotifMeta: (p) => set((s) => ({ notifMeta: { ...s.notifMeta, ...p } })),

        // ---- Break Bad Habits ------------------------------------------------------------
        // Private by design: nothing here posts to feeds or leaderboards, and XP labels (which
        // the server mirrors) never name the habit. Rewards come from honest, recorded days.
        addBadHabit: (h) => {
          const id = uid();
          set((s) => ({ breaks: { ...s.breaks, habits: [...s.breaks.habits, { ...h, id, createdAt: Date.now(), startDate: dateKey() }] } }));
          unlock('break-start');
          return id;
        },
        updateBadHabit: (id, p) => set((s) => ({ breaks: { ...s.breaks, habits: s.breaks.habits.map((h) => (h.id === id ? { ...h, ...p } : h)) } })),
        archiveBadHabit: (id, archived) => set((s) => ({ breaks: { ...s.breaks, habits: s.breaks.habits.map((h) => (h.id === id ? { ...h, archivedAt: archived ? dateKey() : undefined } : h)) } })),
        deleteBadHabit: (id) => set((s) => {
          const marks = { ...s.breaks.marks };
          delete marks[id];
          return { breaks: { habits: s.breaks.habits.filter((h) => h.id !== id), marks, logs: s.breaks.logs.filter((l) => l.habitId !== id), challenges: s.breaks.challenges.filter((c) => c.habitId !== id) } };
        }),
        markBreakDay: (id, date, mark) => {
          const s = get();
          const h = s.breaks.habits.find((x) => x.id === id);
          const today = dateKey();
          if (!h || h.archivedAt || !canMark(h, date, today)) return false;
          const before = s.breaks.marks[id]?.[date];
          if (before === mark || (before === 'setback' && mark === 'clean')) return false;
          const setMarks = (m: Record<string, DayMark>) => set((x) => ({ breaks: { ...x.breaks, marks: { ...x.breaks.marks, [id]: m } } }));
          setMarks({ ...(s.breaks.marks[id] ?? {}), [date]: mark });
          const marks = get().breaks.marks[id];

          if (mark === 'setback') {
            // Changing today's "in control" to a setback takes back what that day paid today.
            if (before === 'clean') { revokePrefix(`ctrl:${id}:`); revokePrefix(`ctrlback:${id}:`); }
            for (const c of get().breaks.challenges) {
              if (c.habitId !== id || !c.completedAt || challengeProgress(c, marks).complete) continue;
              set((x) => ({ breaks: { ...x.breaks, challenges: x.breaks.challenges.map((y) => (y.id === c.id ? { ...y, completedAt: undefined } : y)) } }));
              revoke(`breakch:${c.id}`);
            }
            return true;
          }

          // In control: milestone XP once per habit per milestone, ever.
          const run = currentRun(marks, today);
          for (const [days, xp] of Object.entries(CONTROL_MILESTONES)) {
            const ref = `ctrl:${id}:${days}`;
            if (run >= Number(days) && !get().xp.some((e) => e.ref === ref)) {
              award(xp, `Self-control: ${days} days`, 'self-control', ref, true, 'discipline');
              get().notify({ key: ref, cat: 'streaks', title: `${days} days in control`, body: `“${h.title}”: ${cleanDays(marks)} successful days in total. Keep going.`, href: `/break/${id}` });
            }
          }
          if (run >= 7) unlock('control-7');
          if (run >= 30) unlock('control-30');
          if (run >= 90) unlock('control-90');
          // Comeback: in control again on the first recorded day after a setback.
          const prev = Object.keys(marks).filter((d) => d < date).sort().at(-1);
          if (prev && marks[prev] === 'setback' && !get().xp.some((e) => e.ref === `ctrlback:${id}:${prev}`)) {
            award(COMEBACK_XP, 'Back in control', 'self-control', `ctrlback:${id}:${prev}`, false, 'discipline');
            unlock('self-comeback');
          }
          for (const c of get().breaks.challenges) {
            if (c.habitId !== id || c.completedAt || !challengeProgress(c, marks).complete) continue;
            set((x) => ({ breaks: { ...x.breaks, challenges: x.breaks.challenges.map((y) => (y.id === c.id ? { ...y, completedAt: Date.now() } : y)) } }));
            award(challengeXp(c.days), 'Self-control challenge complete', 'self-control', `breakch:${c.id}`, true, 'discipline');
            unlock('break-challenge');
            get().notify({ key: `breakch:${c.id}`, cat: 'progress', title: 'Challenge complete', body: c.title, href: `/break/${id}` });
          }
          return true;
        },
        logBreak: (l) => {
          const id = uid();
          const date = l.date ?? dateKey();
          const entry: UrgeLog = { ...l, id, date, at: Date.now(), note: l.note?.trim() || undefined, trigger: { ...l.trigger, before: l.trigger.before?.trim() || undefined } };
          set((s) => ({ breaks: { ...s.breaks, logs: [entry, ...s.breaks.logs].slice(0, 2000) } }));
          if (l.kind === 'setback') { get().markBreakDay(l.habitId, date, 'setback'); return id; }
          if (l.outcome === 'resisted' && (l.minutes ?? 0) > 0) {
            const today = dateKey();
            const paid = get().xp.filter((e) => e.source === 'urge' && e.date === today).length;
            if (paid < URGE_XP_PER_DAY) award(URGE_XP, 'Handled an urge', 'urge', `urge:${id}`, false, 'mental');
            unlock('urge-first');
            if (get().breaks.logs.filter((x) => x.kind === 'urge' && x.outcome === 'resisted').length >= 10) unlock('urge-10');
          }
          return id;
        },
        deleteBreakLog: (id) => set((s) => ({ breaks: { ...s.breaks, logs: s.breaks.logs.filter((l) => l.id !== id) } })),
        startBreakChallenge: (c) => {
          const s = get();
          if (!s.breaks.habits.some((h) => h.id === c.habitId) || s.breaks.challenges.some((x) => x.habitId === c.habitId && !x.completedAt)) return null;
          const id = uid();
          set((x) => ({ breaks: { ...x.breaks, challenges: [...x.breaks.challenges, { ...c, id, startDate: dateKey(), attempts: [] }] } }));
          return id;
        },
        restartBreakChallenge: (id) => set((s) => ({
          breaks: { ...s.breaks, challenges: s.breaks.challenges.map((c) => {
            if (c.id !== id || c.completedAt || c.startDate === dateKey()) return c;
            const p = challengeProgress(c, s.breaks.marks[c.habitId]);
            return { ...c, startDate: dateKey(), attempts: [...c.attempts, { start: c.startDate, end: addDays(dateKey(), -1), clean: p.done }] };
          }) },
        })),
        removeBreakChallenge: (id) => set((s) => ({ breaks: { ...s.breaks, challenges: s.breaks.challenges.filter((c) => c.id !== id) } })),
        linkBreakChallenge: (id, eventId) => set((s) => ({ breaks: { ...s.breaks, challenges: s.breaks.challenges.map((c) => (c.id === id ? { ...c, sharedEventId: eventId } : c)) } })),
        wipeBreaks: () => set({ breaks: EMPTY_BREAKS }),

        // ---- Quit Counter ------------------------------------------------------------------
        // Private like Break Bad Habits: never posted, never ranked; XP labels never say what it's for.
        addQuit: (p) => {
          const id = uid();
          const now = Date.now();
          set((s) => ({ quit: { ...s.quit, timers: [...s.quit.timers, newTimer({ ...p, id, now })] } }));
          unlock('quit-start');
          get().checkQuitMilestones(now);
          return id;
        },
        updateQuit: (id, p) => setQuit(id, (t) => ({ ...t, ...p })),
        setQuitStart: (id, startedAt) => {
          setQuit(id, (t) => editStart(t, startedAt, Date.now()));
          get().checkQuitMilestones();
        },
        quitSetback: (id, l) => {
          const t = get().quit.timers.find((x) => x.id === id);
          if (!t || t.archivedAt) return null;
          const now = Date.now();
          const at = Math.min(now, l.at ?? now);
          const log: QuitLog = { id: uid(), habitId: id, at, date: dateKey(new Date(at)), kind: 'setback', trigger: { ...l.trigger, before: l.trigger.before?.trim() || undefined }, note: l.note?.trim() || undefined };
          setQuit(id, (x) => applySetback(x, log, l.restart, now));
          return log.id;
        },
        logQuitCraving: (id, l) => {
          const t = get().quit.timers.find((x) => x.id === id);
          if (!t || t.archivedAt) return null;
          const log: QuitLog = { ...l, id: uid(), habitId: id, at: Date.now(), date: dateKey(), kind: 'urge', note: l.note?.trim() || undefined };
          setQuit(id, (x) => ({ ...x, logs: [log, ...x.logs].slice(0, 2000) }));
          if (l.outcome === 'resisted' && (l.minutes ?? 0) > 0) {
            // Same rule as the Break Bad Habits urge tool: a few rewarded urges a day, shared between both.
            const paid = get().xp.filter((e) => e.source === 'urge' && e.date === dateKey()).length;
            if (paid < URGE_XP_PER_DAY) award(URGE_XP, 'Handled an urge', 'urge', `urge:${log.id}`, false, 'mental');
            unlock('urge-first');
          }
          return log.id;
        },
        deleteQuitLog: (id, logId) => setQuit(id, (t) => ({ ...t, logs: t.logs.filter((l) => l.id !== logId) })),
        logQuitUse: (id, amount) => setQuit(id, (t) => ({ ...t, uses: [{ at: Date.now(), amount: Math.max(0, amount) }, ...t.uses].slice(0, 2000) })),
        addQuitNote: (id, text, mood) => { if (text.trim()) setQuit(id, (t) => ({ ...t, notes: [{ id: uid(), at: Date.now(), text: text.trim().slice(0, 2000), mood }, ...t.notes] })); },
        deleteQuitNote: (id, noteId) => setQuit(id, (t) => ({ ...t, notes: t.notes.filter((n) => n.id !== noteId) })),
        archiveQuit: (id, archived) => setQuit(id, (t) => ({ ...t, archivedAt: archived ? Date.now() : undefined })),
        deleteQuit: (id) => set((s) => ({ quit: { ...s.quit, timers: s.quit.timers.filter((t) => t.id !== id) } })),
        markQuitSeen: (id, hours) => setQuit(id, (t) => ({ ...t, seen: [...new Set([...t.seen, ...hours])] })),
        checkQuitMilestones: (now = Date.now()) => {
          const reached: { timerId: string; hours: number }[] = [];
          for (const t of get().quit.timers) {
            const due = dueMilestones(t, now);
            if (!due.length) continue;
            // Recorded first, so a second check (another screen, the next tick) finds nothing to do.
            const backdated = due.filter((d) => d.at < t.xpFrom).map((d) => d.hours);
            setQuit(t.id, (x) => ({ ...x, milestones: { ...x.milestones, ...Object.fromEntries(due.map((d) => [String(d.hours), Math.min(now, d.at)])) }, seen: [...new Set([...x.seen, ...backdated])] }));
            for (const d of due) {
              reached.push({ timerId: t.id, hours: d.hours });
              if (d.at < t.xpFrom) continue; // time before tracking: a badge, quietly
              if (d.xp > 0 && !get().xp.some((e) => e.ref === d.ref)) award(d.xp, `Quit milestone: ${d.hours >= 48 ? `${Math.round(d.hours / 24)} days` : `${d.hours} hours`}`, 'quit', d.ref, true, 'discipline');
              const ach = ({ 24: 'quit-24h', 168: 'quit-7', 720: 'quit-30', 2160: 'quit-90', 8760: 'quit-365' } as Record<number, string>)[d.hours];
              if (ach) unlock(ach);
              const txt = quitText(t, 'milestone', get().quit.notif.privateText, { hours: d.hours, now });
              get().notify({ key: `quit-ms:${t.id}:${d.hours}`, cat: 'streaks', title: txt.title, body: txt.body, href: `/break/quit/${t.id}`, at: Math.min(now, d.at) });
            }
          }
          return reached;
        },
        setQuitNotif: (p) => set((s) => ({ quit: { ...s.quit, notif: { ...s.quit.notif, ...p } } })),
        setQuitCloud: (on) => set((s) => ({ quit: { ...s.quit, cloud: on } })),
        wipeQuit: () => set((s) => ({ quit: { ...EMPTY_QUIT, notif: s.quit.notif, cloud: s.quit.cloud } })),

        wipeTransformation: () => {
          const s = get();
          s.proofs.forEach((p) => removeMedia(p.uri));
          s.letters.forEach((l) => l.photos.forEach((u) => removeMedia(u)));
          s.photos.forEach((p) => removeMedia(p.uri));
          set({ proofs: [], letters: [], measurements: [], photos: [] });
        },

        useFreeze: (id, date) => {
          const s = get();
          const h = s.habits.find((x) => x.id === id);
          if (!h || s.freezeBank <= 0 || freezableDay(h, s) !== date) return false;
          set({ freezeBank: s.freezeBank - 1, frozen: { ...s.frozen, [id]: [...(s.frozen[id] ?? []), date] } });
          return true;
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
          if (complete && !g.completedAt) {
            award(XP.goalComplete, `Goal: ${g.title}`, 'goal', `goal:${goalId}`, true);
            unlock('goal-done');
            get().notify({ key: `goal:${goalId}`, cat: 'progress', title: 'Goal reached', body: g.title, href: `/goal/${goalId}` });
          }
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
          const ok = award(amount, label, source, ref) > 0;
          if (ok && source === 'quest') get().notify({ key: `quest:${ref}`, cat: 'progress', title: 'Challenge completed', body: `${label} · +${amount} XP`, href: '/quests' });
          return ok;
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

        setPremium: (plan, server) => {
          const renews = addDays(dateKey(), plan === 'annual' ? 365 : 30);
          set((s) => ({ profile: { ...s.profile, premium: plan ? (server ? { plan, ...server } : { plan, since: Date.now(), renews }) : null } }));
        },

        popCelebration: () => set((s) => ({ celebrations: s.celebrations.slice(1) })),
        resetAll: () => set({ ...initial, profile: { ...initial.profile, joinedAt: Date.now() } }),

        setAssessment: (a) => set({ assessment: a }),
        setPlan: (p) => set({ plan: p }),
        applyPlan: () => {
          const s = get();
          const plan = s.plan;
          if (!plan) return;
          const now = Date.now() - 60_000;
          const today = dateKey();
          const actions = plan.sections.filter((x) => x.status === 'accepted').flatMap((sec) => sec.actions);
          const wanted = new Set(actions.map((a) => a.id));
          // Re-applying keeps each mission's habit (its id, history, streak, level, order and reminders).
          // A live mission habit wins; otherwise an archived one comes back with its history.
          const old = new Map<string, Habit>();
          for (const h of s.habits) {
            if (!h.mission) continue;
            const cur = old.get(h.mission);
            if (!cur || (cur.archivedAt && !h.archivedAt)) old.set(h.mission, h);
          }
          const made: Habit[] = actions.map((a) => {
            const prev = old.get(a.id);
            const restored = prev?.archivedAt ? { archivedAt: undefined, pauses: prev.archivedAt < today ? [...(prev.pauses ?? []), { from: prev.archivedAt, to: today }] : prev.pauses } : {};
            return { ...prev, ...restored, id: prev?.id ?? uid(), title: a.title, detail: a.detail, minutes: a.minutes, mission: a.id, pillar: a.pillar, icon: a.icon, difficulty: a.difficulty, days: a.days, time: a.time, kind: 'build' as const, private: a.private, createdAt: prev?.createdAt ?? now };
          });
          const byId = new Map(made.map((h) => [h.id, h]));
          // Missions the new plan no longer has are archived, never deleted: history, XP and streaks stay.
          // One already done today is archived from tomorrow, so today's completion still counts.
          const habits = s.habits.map((h) => byId.get(h.id) ?? (h.mission && !h.archivedAt && !wanted.has(h.mission) ? { ...h, archivedAt: isDone(s, h.id, today) ? addDays(today, 1) : today } : h));
          const fresh = made.filter((h) => !s.habits.some((x) => x.id === h.id));
          const all = [...habits, ...fresh];
          const live = new Set(all.filter((h) => !h.archivedAt).map((h) => h.id));
          const books = plan.sections.flatMap((x) => (x.status === 'accepted' ? x.books : [])).filter((b, i, list) => list.findIndex((y) => y.id === b.id) === i).map((b, i) => ({ bookId: b.id, status: (i === 0 ? 'reading' : 'want') as ReadingItem['status'], pagesRead: 0, notes: [] as string[] }));
          // Only routines the plan made are rebuilt; routines you made yourself are kept.
          const planMade = (r: Routine) => r.fromPlan || ((r.name === 'Morning routine' || r.name === 'Night routine') && r.habitIds.every((id) => s.habits.find((h) => h.id === id)?.mission));
          const routines: Routine[] = s.routines.filter((r) => !planMade(r)).map((r) => ({ ...r, habitIds: r.habitIds.filter((id) => live.has(id)) }));
          const morning = made.filter((h) => h.time < '09:00').map((h) => h.id);
          const night = made.filter((h) => h.time >= '20:30').map((h) => h.id);
          if (morning.length > 1) routines.push({ id: uid(), name: 'Morning routine', kind: 'morning', time: made.find((h) => h.id === morning[0])!.time, habitIds: morning, fromPlan: true });
          if (night.length > 1) routines.push({ id: uid(), name: 'Night routine', kind: 'night', time: '20:30', habitIds: night, fromPlan: true });
          set((st) => ({ habits: all, routines, reading: [...books.filter((b) => !st.reading.some((r) => r.bookId === b.bookId)), ...st.reading] }));
        },
        setPlanSetup: (p) => set({ planSetup: p }),
        activatePlan: (next, mode, assessment) => {
          if (get().plan?.status === 'paused') get().resumePlan();
          const s = get();
          const cur = s.plan;
          const editing = mode === 'edit' && !!cur;
          const id = editing && cur?.id ? cur.id : uid();
          const history = !editing && cur
            ? [{ id: cur.id ?? uid(), title: cur.sections.filter((x) => x.status === 'accepted').map((x) => x.title).join(' · ') || 'Plan', createdAt: cur.createdAt, activatedAt: cur.activatedAt, endedAt: Date.now(), weeks: cur.weeks, areas: cur.prefs?.areas ?? [] }, ...s.planHistory]
            : s.planHistory;
          const startDate = editing && cur?.startDate ? cur.startDate : dateKey();
          const plan: Plan & PlanMeta = { ...next, id, status: 'active', startDate, activatedAt: editing && cur?.activatedAt ? cur.activatedAt : Date.now(), pausedAt: undefined, pausedHabitIds: undefined };
          set((st) => ({ plan, planHistory: history, planSetup: null, assessment, profile: { ...st.profile, areas: assessment.goals, minutes: assessment.minutes }, prefs: next.prefs ? { ...st.prefs, tone: next.prefs.coach } : st.prefs }));
          get().applyPlan();
          // The plan's goal goes to Journey → Goals, once per plan (editing updates it, never duplicates).
          const g = next.goal;
          if (g) {
            const deadline = addDays(startDate, g.days);
            const goals = get().goals;
            const existing = goals.find((x) => x.planId === id && !x.completedAt) ?? goals.find((x) => !x.completedAt && x.title.toLowerCase() === g.title.toLowerCase());
            if (existing) {
              const have = new Set(existing.milestones.map((m) => m.title));
              const keep = existing.milestones.filter((m) => m.done || !m.title.startsWith('Week ') || g.milestones.includes(m.title));
              const added = g.milestones.filter((t) => !have.has(t)).map((t) => ({ id: uid(), title: t, done: false }));
              set((st) => ({ goals: st.goals.map((x) => (x.id === existing.id ? { ...x, title: g.title, deadline, planId: id, milestones: [...keep, ...added] } : x)) }));
            } else {
              const goalId = get().addGoal({ title: g.title, pillar: g.pillar, term: g.days > 60 ? 'long' : 'short', deadline, why: assessment.futureSelf || undefined, milestones: g.milestones.map((t) => ({ id: uid(), title: t, done: false })) });
              set((st) => ({ goals: st.goals.map((x) => (x.id === goalId ? { ...x, planId: id } : x)) }));
            }
          }
          if (next.joinChallenge && next.challengeId && !get().bosses[next.challengeId]) get().startBoss(next.challengeId);
        },
        pausePlan: () => {
          const s = get();
          if (!s.plan || s.plan.status === 'paused') return;
          const ids = s.habits.filter((h) => h.mission && !h.archivedAt && !(h.pauses ?? []).some((p) => !p.to)).map((h) => h.id);
          ids.forEach((id) => get().pauseHabit(id));
          set((st) => ({ plan: st.plan ? { ...st.plan, status: 'paused', pausedAt: Date.now(), pausedHabitIds: ids } : st.plan }));
        },
        resumePlan: () => {
          const s = get();
          if (!s.plan || s.plan.status !== 'paused') return;
          (s.plan.pausedHabitIds ?? []).forEach((id) => get().resumeHabit(id));
          set((st) => ({ plan: st.plan ? { ...st.plan, status: 'active', pausedAt: undefined, pausedHabitIds: undefined } : st.plan }));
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
          if (newPrs.length) {
            set((s) => ({ celebrations: [...s.celebrations, { type: 'pr', label: newPrs[0] }] }));
            for (const ex of newPrs) get().notify({ key: `pr:${ex}:${prs[ex]}`, cat: 'progress', title: 'New personal record', body: `${ex.replace(/-/g, ' ')}: ${prs[ex]}${w.sets.find((x) => x.exercise === ex)?.weight ? ' kg' : ' reps'}`, href: '/training' });
          }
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

        correctHabit: (id, reason, date = dateKey()) => {
          const s = get();
          const today = dateKey();
          const h = s.habits.find((x) => x.id === id);
          const log = s.habitLogs[`${id}:${date}`];
          // Today's check-ins, or yesterday's if it was logged today (so its XP can be removed too).
          const allowed = date === today || (date === addDays(today, -1) && !!log && dateKey(new Date(log.loggedAt)) === today);
          if (!h || !isDone(s, id, date) || !allowed) return;
          const logs = { ...s.habitLogs };
          delete logs[`${id}:${date}`];
          // The completion goes, but the correction stays in history with its reason.
          set({ completions: { ...s.completions, [id]: (s.completions[id] ?? []).filter((d) => d !== date) }, habitLogs: logs, corrections: [{ at: Date.now(), ref: `habit:${id}:${date}`, label: h.title, reason }, ...s.corrections] });
          revoke(`habit:${id}:${date}`);
          revokePrefix(`streak:${id}:`);
          revoke(`allhabits:${date}`);
          if (h.routineId) revoke(`routine:${h.routineId}:${date}`);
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
      version: 6, // 6: removes made-up test data that got into an account (src/lib/test-data.ts)
      migrate: (persisted) => removeTestData({ ...initial, ...(persisted as object) }) as unknown as State & Actions,
      storage: coalescedStorage<State & Actions>(),
      partialize: (s) => {
        const { celebrations: _c, ...rest } = s;
        return rest as unknown as State & Actions;
      },
    },
  ),
);

// ---- Hook --------------------------------------------------------------------------------
type AppState = State & Actions;
const HIDDEN_CATCH_UP_MS = 1200;
const identity = (s: AppState) => s;

/**
 * `useApp()` / `useApp(selector)`: same contract as zustand's hook (a selector must return a stable
 * value, as in zustand v5), plus one rule: a component inside a screen that is not focused (a tab
 * in the background, a screen under another one in the stack) is not re-rendered on store changes.
 * Expo Router keeps visited tabs mounted and ignores `freezeOnBlur`, so without this every tap
 * re-rendered every screen visited so far, synchronously, inside the tap. A hidden screen that missed
 * changes catches up once in the background shortly afterwards (or immediately if it is focused
 * first), and anything rendered outside a navigator (root layout, celebrations) stays live.
 */
function useAppHook(): AppState;
function useAppHook<T>(selector: (s: AppState) => T): T;
function useAppHook<T>(selector?: (s: AppState) => T) {
  const select = (selector ?? identity) as (s: AppState) => T;
  const nav = useContext(NavigationContext);
  const subscribe = useCallback((notify: () => void) => {
    let missed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const catchUp = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (missed) { missed = false; notify(); }
    };
    const unsubscribe = appStore.subscribe(() => {
      if (!nav || nav.isFocused()) { notify(); return; }
      // Hidden: don't render now (that's what made taps slow). Catch up once, in the background,
      // shortly after the burst of changes settles, so switching back to this screen is instant.
      missed = true;
      if (!timer) timer = setTimeout(catchUp, HIDDEN_CATCH_UP_MS);
    });
    const offFocus = nav?.addListener('focus', catchUp);
    return () => { unsubscribe(); offFocus?.(); if (timer) clearTimeout(timer); };
  }, [nav]);
  const getSnapshot = () => select(appStore.getState());
  const slice = useSyncExternalStore(subscribe, getSnapshot, () => select(appStore.getInitialState()));
  useDebugValue(slice);
  return slice;
}

export const useApp = Object.assign(useAppHook, appStore) as typeof useAppHook & Omit<typeof appStore, never>;


// The points economy. XP represents real effort, so every rule here exists to stop farming:
// a daily cap, one reward per habit per scheduled day, a minimum age for tasks, and undo
// removing the reward. XP can never be bought.

export const DAILY_XP_CAP = 300;
/** Free plan limits. Generous enough to build real habits; Premium removes them. */
export const FREE_LIMITS = { habits: 5, goals: 3 } as const;
/** A task must exist at least this long before completing it earns XP. */
export const TASK_MIN_AGE_MS = 5 * 60 * 1000;
/** At most this many tasks earn XP per day; more can still be checked off. */
export const TASKS_WITH_XP_PER_DAY = 8;

export type Difficulty = 'easy' | 'medium' | 'hard';
export type Priority = 'high' | 'normal' | 'low';

export const XP = {
  habit: { easy: 10, medium: 20, hard: 30 } as Record<Difficulty, number>,
  task: { high: 15, normal: 10, low: 5 } as Record<Priority, number>,
  routineComplete: 20,
  milestone: 50,
  goalComplete: 150,
  quest: 30,
  weeklyChallenge: 120,
  checkIn: 15,
  reflection: 10,
  comeback: 15,
  consistencyWeek: 50, // 80%+ consistency over the last 7 days, once per week
} as const;

// ---- Levels --------------------------------------------------------------------------
/** Total XP needed to reach `level` (level 1 = 0). Grows gently: L2 100, L5 1,000, L10 4,500. */
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelFromXp(total: number) {
  let level = 1;
  while (xpForLevel(level + 1) <= total) level++;
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, intoLevel: total - floor, levelSize: next - floor, toNext: next - total, progress: (total - floor) / (next - floor) };
}

// ---- Ranks ---------------------------------------------------------------------------
export const RANKS = [
  { id: 'beginner', name: 'Beginner', min: 0, achievements: 0, streak: 0, color: '#6B6B6B' },
  { id: 'rookie', name: 'Rookie', min: 500, achievements: 2, streak: 3, color: '#858585' },
  { id: 'grinder', name: 'Grinder', min: 1500, achievements: 4, streak: 7, color: '#9E9E9E' },
  { id: 'disciplined', name: 'Disciplined', min: 3500, achievements: 6, streak: 14, color: '#B8B8B8' },
  { id: 'elite', name: 'Elite', min: 7000, achievements: 9, streak: 21, color: '#D1D1D1' },
  { id: 'master', name: 'Master', min: 12000, achievements: 12, streak: 30, color: '#E8E8E8' },
  { id: 'legendary', name: 'Legendary', min: 20000, achievements: 15, streak: 60, color: '#FFFFFF' },
] as const;

export type Rank = (typeof RANKS)[number];

/**
 * Rank needs XP AND earned achievements AND a best streak, so higher ranks can't be reached
 * by repeating easy tasks. Omit `achievements`/`bestStreak` for an XP-only estimate.
 */
export function rankFromXp(total: number, achievements = Infinity, bestStreak = Infinity) {
  const ok = (r: Rank) => total >= r.min && achievements >= r.achievements && bestStreak >= r.streak;
  let i = 0;
  while (i + 1 < RANKS.length && ok(RANKS[i + 1])) i++;
  const rank = RANKS[i];
  const next = RANKS[i + 1] ?? null;
  const parts = next ? [
    { label: `${next.min.toLocaleString('en-US')} XP`, have: Math.min(total, next.min), need: next.min },
    { label: `${next.achievements} achievements`, have: Math.min(achievements, next.achievements), need: next.achievements },
    { label: `${next.streak}-day best streak`, have: Math.min(bestStreak, next.streak), need: next.streak },
  ].filter((p) => p.need > 0) : [];
  const progress = next ? parts.reduce((a, p) => a + p.have / p.need, 0) / Math.max(1, parts.length) : 1;
  return { rank, next, progress, toNext: next ? Math.max(0, next.min - total) : 0, index: i, requirements: parts };
}

// ---- Communities (unlocked by lifetime XP, never by payment) --------------------------
export const COMMUNITIES = [
  { id: 'camp', name: 'Beginner Camp', min: 0, rank: 'Beginner', members: 48210, blurb: 'Start here. No question is too small.', color: '#6B6B6B' },
  { id: 'rise', name: 'The Rise', min: 500, rank: 'Rookie', members: 21940, blurb: 'Your first 500 XP are behind you. Keep the momentum.', color: '#858585' },
  { id: 'hall', name: 'Grinder Hall', min: 1500, rank: 'Grinder', members: 9820, blurb: 'Weekly accountability pods and study rooms.', color: '#9E9E9E' },
  { id: 'den', name: 'Disciplined Den', min: 3500, rank: 'Disciplined', members: 4110, blurb: 'Deep work sprints and 90-day arcs.', color: '#B8B8B8' },
  { id: 'circle', name: 'Elite Circle', min: 7000, rank: 'Elite', members: 1620, blurb: 'Mentor newer members, run challenges.', color: '#D1D1D1' },
  { id: 'masters', name: 'Masters', min: 12000, rank: 'Master', members: 540, blurb: 'Long-game builders sharing what worked.', color: '#E8E8E8' },
  { id: 'legends', name: 'Legends', min: 20000, rank: 'Legendary', members: 96, blurb: 'The few who kept showing up for a year.', color: '#FFFFFF' },
] as const;

export type Community = (typeof COMMUNITIES)[number];

export function communityAccess(total: number) {
  return COMMUNITIES.map((c) => ({ ...c, unlocked: total >= c.min, progress: Math.min(1, total / Math.max(1, c.min)) }));
}

// ---- Daily cap -----------------------------------------------------------------------
/** How much of `amount` can still be awarded today given XP already earned today. */
export function capAward(earnedToday: number, amount: number, bonus = false): number {
  if (bonus) return amount; // milestones and goal completions are rare by design
  return Math.max(0, Math.min(amount, DAILY_XP_CAP - earnedToday));
}

// ---- Consistency ---------------------------------------------------------------------
/** 0–100. 60% weight on the last 7 days, 40% on the last 30. Recovered days count as done. */
export function consistencyScore(done7: number, planned7: number, done30: number, planned30: number): number {
  const a = planned7 ? done7 / planned7 : 0;
  const b = planned30 ? done30 / planned30 : 0;
  return Math.round((a * 0.6 + b * 0.4) * 100);
}

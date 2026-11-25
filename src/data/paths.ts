import type { IconName } from '@/components/icon';
import type { Habit, XpEvent } from '@/store/app';
import type { Pillar } from '@/theme';

// The real-life skill tree. Every point in a path comes from an XP event the user actually
// earned (already capped per day), so a path can only grow when the person does.

export type PathId = 'strength' | 'discipline' | 'intelligence' | 'confidence' | 'appearance' | 'productivity' | 'wealth' | 'spirituality' | 'resilience' | 'creativity';

export type SkillNode = { level: number; title: string; meaning: string };
export type SkillPath = { id: PathId; name: string; icon: IconName; mission: string; blurb: string; nodes: SkillNode[]; private?: boolean };

/** XP needed to reach each path level (index = level - 1). Later levels take much longer. */
export const PATH_LEVELS = [0, 60, 180, 360, 600, 950, 1400, 2000, 2800, 3800];

export const SKILL_PATHS: SkillPath[] = [
  { id: 'strength', name: 'Strength', icon: 'dumbbell', mission: 'Strength Training Mission', blurb: 'Gym, calisthenics, fitness and athletic ability.', nodes: [
    { level: 1, title: 'First Rep', meaning: 'You started training.' },
    { level: 3, title: 'Steady Lifter', meaning: 'Training is part of your week.' },
    { level: 5, title: 'Iron Habit', meaning: 'Months of real sessions behind you.' },
    { level: 7, title: 'Athlete', meaning: 'Strength and fitness you can feel every day.' },
    { level: 10, title: 'Titan', meaning: 'A body built by years of showing up.' },
  ] },
  { id: 'discipline', name: 'Discipline', icon: 'shield', mission: 'Discipline Mission', blurb: 'Consistency, self-control, routines and time.', nodes: [
    { level: 1, title: 'Kept a Promise', meaning: 'You did what you planned.' },
    { level: 3, title: 'Routine Builder', meaning: 'Your mornings and nights have a shape.' },
    { level: 5, title: 'Unshaken', meaning: 'You show up on hard days too.' },
    { level: 7, title: 'Iron Will', meaning: 'Discipline is who you are now.' },
    { level: 10, title: 'Master of Self', meaning: 'Years of keeping your word to yourself.' },
  ] },
  { id: 'intelligence', name: 'Intelligence', icon: 'brain', mission: 'Knowledge Mission', blurb: 'Reading, studying, memory and learning.', nodes: [
    { level: 1, title: 'Curious Mind', meaning: 'You opened a book.' },
    { level: 3, title: 'Reader', meaning: 'Reading is a daily thing.' },
    { level: 5, title: 'Scholar', meaning: 'Real study, tested and remembered.' },
    { level: 7, title: 'Strategist', meaning: 'You think in models, not guesses.' },
    { level: 10, title: 'Sage', meaning: 'A library in your head.' },
  ] },
  { id: 'confidence', name: 'Confidence', icon: 'users', mission: 'Confidence Mission', blurb: 'Communication, social skills and speaking up.', nodes: [
    { level: 1, title: 'First Step Out', meaning: 'You started one brave conversation.' },
    { level: 3, title: 'Easy Talker', meaning: 'Talking to people feels lighter.' },
    { level: 5, title: 'Presence', meaning: 'People notice when you walk in.' },
    { level: 7, title: 'Speaker', meaning: 'You can hold a room.' },
    { level: 10, title: 'Leader', meaning: 'Others follow your lead.' },
  ] },
  { id: 'appearance', name: 'Appearance', icon: 'smile', mission: 'Self-Care Mission', blurb: 'Grooming, skincare, style and presentation.', nodes: [
    { level: 1, title: 'Fresh Start', meaning: 'You began a self-care routine.' },
    { level: 3, title: 'Well Kept', meaning: 'Grooming is automatic.' },
    { level: 5, title: 'Sharp', meaning: 'You look like you take care of yourself.' },
    { level: 7, title: 'Refined', meaning: 'Style that fits who you are.' },
    { level: 10, title: 'Iconic', meaning: 'Presentation is second nature.' },
  ] },
  { id: 'productivity', name: 'Productivity', icon: 'clock', mission: 'Productivity Mission', blurb: 'Focus, finishing tasks and responsibilities.', nodes: [
    { level: 1, title: 'First Focus', meaning: 'One distraction-free block done.' },
    { level: 3, title: 'Finisher', meaning: 'You complete what you start.' },
    { level: 5, title: 'Deep Worker', meaning: 'Long focus is normal for you.' },
    { level: 7, title: 'Operator', meaning: 'Your week runs like a system.' },
    { level: 10, title: 'Architect', meaning: 'You build big things, block by block.' },
  ] },
  { id: 'wealth', name: 'Wealth', icon: 'wallet', mission: 'Career Mission', blurb: 'Money skills, career and business.', nodes: [
    { level: 1, title: 'Money Aware', meaning: 'You looked at where money goes.' },
    { level: 3, title: 'Builder', meaning: 'A real project is moving.' },
    { level: 5, title: 'Earner', meaning: 'Your skills are worth more.' },
    { level: 7, title: 'Investor', meaning: 'Money works for you.' },
    { level: 10, title: 'Founder', meaning: 'You create value at scale.' },
  ] },
  { id: 'spirituality', name: 'Spirituality', icon: 'sparkles', mission: 'Spiritual Growth Mission', blurb: 'Faith, prayer, scripture and reflection, your way. Private.', private: true, nodes: [
    { level: 1, title: 'Seeker', meaning: 'You made time for your practice.' },
    { level: 3, title: 'Devoted', meaning: 'Your practice is part of every day.' },
    { level: 5, title: 'Grounded', meaning: 'Calm that holds under pressure.' },
    { level: 7, title: 'Steadfast', meaning: 'Years of quiet consistency.' },
    { level: 10, title: 'Illuminated', meaning: 'A life shaped by what you believe.' },
  ] },
  { id: 'resilience', name: 'Resilience', icon: 'heart', mission: 'Resilience Mission', blurb: 'Handling setbacks, patience and calm.', nodes: [
    { level: 1, title: 'Got Back Up', meaning: 'You came back after a bad day.' },
    { level: 3, title: 'Steady', meaning: 'Bad days don’t knock you out.' },
    { level: 5, title: 'Unbreakable', meaning: 'Setbacks make you sharper.' },
    { level: 7, title: 'Anchor', meaning: 'Others lean on your calm.' },
    { level: 10, title: 'Phoenix', meaning: 'You rise every single time.' },
  ] },
  { id: 'creativity', name: 'Creativity', icon: 'pen', mission: 'Skill Development Mission', blurb: 'Hobbies, new skills and making things.', nodes: [
    { level: 1, title: 'Tinkerer', meaning: 'You practised something new.' },
    { level: 3, title: 'Apprentice', meaning: 'A skill is taking shape.' },
    { level: 5, title: 'Maker', meaning: 'You make things people notice.' },
    { level: 7, title: 'Craftsman', meaning: 'Real skill, earned slowly.' },
    { level: 10, title: 'Virtuoso', meaning: 'Mastery of your craft.' },
  ] },
];

export const pathById = (id: PathId) => SKILL_PATHS.find((p) => p.id === id)!;

const MISSION_PATH: Record<string, PathId> = {
  workout: 'strength', steps: 'strength', read: 'intelligence', study: 'intelligence', plan: 'discipline', shutdown: 'discipline',
  focus: 'productivity', project: 'wealth', breathe: 'resilience', social: 'confidence', groom: 'appearance',
};
const PILLAR_PATH: Record<Pillar, PathId> = { body: 'strength', mind: 'intelligence', discipline: 'discipline', spirit: 'spirituality', wellness: 'resilience', social: 'confidence', growth: 'creativity' };
const STAT_PATH: Record<string, PathId> = { physical: 'strength', intellect: 'intelligence', discipline: 'discipline', mental: 'resilience', social: 'confidence', ambition: 'wealth' };

/** Which skill path a mission trains. */
export function pathOfHabit(h: Pick<Habit, 'mission' | 'pillar'>): PathId {
  if (h.mission?.startsWith('spirit')) return 'spirituality';
  return (h.mission && MISSION_PATH[h.mission]) || PILLAR_PATH[h.pillar];
}

/** RPG name for a mission, e.g. "Strength Training Mission". */
export const missionKind = (h: Pick<Habit, 'mission' | 'pillar'>) => pathById(pathOfHabit(h)).mission;

/** Which skill path an earned XP event developed. */
export function pathOfEvent(e: XpEvent, habits: Habit[]): PathId | null {
  if (e.ref?.startsWith('habit:')) {
    const h = habits.find((x) => x.id === e.ref!.split(':')[1]);
    if (h) return pathOfHabit(h);
  }
  if (e.source === 'workout' || e.ref?.startsWith('skill:')) return 'strength';
  if (e.source === 'reading' || e.ref?.startsWith('book:')) return 'intelligence';
  if (e.source === 'focus') return e.stat === 'intellect' ? 'intelligence' : 'productivity';
  if (e.source === 'task' || e.source === 'goal' || e.source === 'milestone') return e.stat ? STAT_PATH[e.stat] ?? 'productivity' : 'productivity';
  if (e.source === 'comeback' || e.source === 'reset' || e.source === 'urge') return 'resilience';
  if (e.source === 'self-control') return 'discipline';
  if (e.source === 'routine' || e.source === 'checkin' || e.source === 'reflection' || e.source === 'quest') return 'discipline';
  return e.stat ? STAT_PATH[e.stat] ?? null : null;
}

export function pathLevel(xp: number) {
  let lv = 1;
  while (lv < PATH_LEVELS.length && xp >= PATH_LEVELS[lv]) lv++;
  const floor = PATH_LEVELS[lv - 1];
  const next = PATH_LEVELS[lv] ?? null;
  return { level: lv, xp, progress: next ? (xp - floor) / (next - floor) : 1, toNext: next ? next - xp : 0, max: !next };
}

/** Total XP earned in one path. */
export function pathXpOf(s: { xp: XpEvent[]; habits: Habit[] }, id: PathId) {
  return s.xp.reduce((a, e) => (e.amount > 0 && pathOfEvent(e, s.habits) === id ? a + e.amount : a), 0);
}

/** Achievements for reaching each named node of a path (Spirituality stays private, so none). */
export const PATH_ACHIEVEMENTS = SKILL_PATHS.filter((p) => !p.private).flatMap((p) => p.nodes.filter((n) => n.level > 1).map((n) => ({
  id: `path-${p.id}-${n.level}`, name: n.title, detail: `${p.name} path level ${n.level}`, rarity: (n.level >= 10 ? 'legendary' : n.level >= 5 ? 'epic' : 'rare') as 'rare' | 'epic' | 'legendary',
})));

/** XP and level for every path, from the real XP log. */
export function pathStats(s: { xp: XpEvent[]; habits: Habit[] }) {
  const sum: Record<PathId, number> = { strength: 0, discipline: 0, intelligence: 0, confidence: 0, appearance: 0, productivity: 0, wealth: 0, spirituality: 0, resilience: 0, creativity: 0 };
  for (const e of s.xp) {
    if (e.amount <= 0) continue;
    const p = pathOfEvent(e, s.habits);
    if (p) sum[p] += e.amount;
  }
  return SKILL_PATHS.map((p) => ({ ...p, ...pathLevel(sum[p.id]) }));
}

/** XP gained per path in a date range (for "skill gains" after a level-up or a week). */
export function pathGains(s: { xp: XpEvent[]; habits: Habit[] }, since: string) {
  const out: Partial<Record<PathId, number>> = {};
  for (const e of s.xp) {
    if (e.date < since || e.amount <= 0) continue;
    const p = pathOfEvent(e, s.habits);
    if (p) out[p] = (out[p] ?? 0) + e.amount;
  }
  return out;
}

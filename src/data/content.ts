import type { IconName } from '@/components/icon';
import { PATH_ACHIEVEMENTS } from '@/data/paths';
import type { Pillar } from '@/theme';
import type { Difficulty } from '@/lib/xp';

// Static product content. Science notes are written as plain, cautious statements of
// well-established findings; they never promise outcomes.

export type Area = { id: string; name: string; icon: IconName; pillar: Pillar };

export const AREAS: Area[] = [
  { id: 'fitness', name: 'Fitness', icon: 'dumbbell', pillar: 'body' },
  { id: 'health', name: 'Health', icon: 'droplet', pillar: 'wellness' },
  { id: 'grooming', name: 'Grooming', icon: 'smile', pillar: 'social' },
  { id: 'learning', name: 'Learning', icon: 'book', pillar: 'mind' },
  { id: 'productivity', name: 'Productivity', icon: 'bolt', pillar: 'discipline' },
  { id: 'discipline', name: 'Discipline', icon: 'shield', pillar: 'discipline' },
  { id: 'wellness', name: 'Mental wellness', icon: 'brain', pillar: 'wellness' },
  { id: 'finance', name: 'Finance', icon: 'wallet', pillar: 'growth' },
  { id: 'social', name: 'Social skills', icon: 'users', pillar: 'social' },
  { id: 'spiritual', name: 'Spiritual growth', icon: 'sparkles', pillar: 'spirit' },
];

export type Path = { id: string; name: string; short: string; icon: IconName; pillar: Pillar; inspiredBy: string; trains: string[]; science: string };

export const PATHS: Path[] = [
  { id: 'athlete', name: 'The Athlete', short: 'Strength, endurance, recovery', icon: 'dumbbell', pillar: 'body', inspiredBy: 'Captain America’s conditioning', trains: ['Strength 3x a week', 'Zone 2 cardio', 'Mobility', 'Sleep 7–9 h'], science: 'Muscles and endurance improve when training load rises gradually and recovery keeps up. Rest days are part of the plan, not a break from it.' },
  { id: 'disciplined', name: 'The Disciplined One', short: 'Habits, routines, time', icon: 'shield', pillar: 'discipline', inspiredBy: 'Batman’s preparation', trains: ['Fixed wake time', 'Plan the day', 'Phone-free blocks'], science: 'Linking a habit to a fixed cue (“after coffee, I plan my day”) makes it more likely to happen. Repetition in a stable context is what makes it automatic.' },
  { id: 'strategist', name: 'The Strategist', short: 'Planning, decisions', icon: 'target', pillar: 'mind', inspiredBy: 'Black Panther’s composure', trains: ['Weekly review', 'Decision journal', 'Chess or strategy practice'], science: 'Specific, challenging goals with regular feedback tend to lead to better performance than vague “do your best” goals.' },
  { id: 'intellectual', name: 'The Intellectual', short: 'Reading, memory, learning', icon: 'book', pillar: 'mind', inspiredBy: 'Bruce Wayne’s continuous learning', trains: ['Daily reading', 'Spaced review', 'Teach what you learn'], science: 'Spacing practice over days and testing yourself (instead of rereading) leads to longer-lasting memory.' },
  { id: 'guardian', name: 'The Guardian', short: 'Calm, confidence, communication', icon: 'heart', pillar: 'wellness', inspiredBy: 'Spider-Man’s responsibility', trains: ['Breathing practice', 'Hard conversations', 'Gratitude'], science: 'Slow breathing and naming emotions can help reduce stress in the moment. Confidence grows from small, repeated successes.' },
  { id: 'inventor', name: 'The Inventor', short: 'Creativity, building things', icon: 'bolt', pillar: 'growth', inspiredBy: 'Tony Stark’s problem-solving', trains: ['Build one small project', 'Deliberate practice', 'Ship weekly'], science: 'Skills improve fastest with deliberate practice: focused work on a specific weakness, with quick feedback.' },
];

export const FAITHS = ['Islam', 'Christianity', 'Judaism', 'Hinduism', 'Buddhism', 'Sikhism', 'Another tradition', 'Not religious'] as const;
export type Faith = (typeof FAITHS)[number];

export const PRACTICES: Record<Faith, string[]> = {
  Islam: ['Pray the daily prayers', 'Read Qur’an', 'Remembrance (dhikr)', 'Give charity', 'Gratitude reflection'],
  Christianity: ['Prayer', 'Read the Bible', 'Gratitude reflection', 'Serve someone', 'Fellowship (weekly)'],
  Judaism: ['Prayer', 'Torah study', 'Prepare for Shabbat (weekly)', 'Tzedakah', 'Gratitude reflection'],
  Hinduism: ['Prayer or puja', 'Read scripture', 'Meditation', 'Seva (service)', 'Gratitude reflection'],
  Buddhism: ['Meditation', 'Read the teachings', 'Mindful walk', 'Act of generosity', 'Gratitude reflection'],
  Sikhism: ['Nitnem prayers', 'Read Gurbani', 'Simran', 'Seva (service)', 'Gratitude reflection'],
  'Another tradition': ['Prayer or contemplation', 'Read sacred texts', 'Act of kindness', 'Gratitude reflection'],
  'Not religious': ['Mindful breathing, 5 min', 'Three things I’m grateful for', 'Reflect on my values', 'Act of kindness', 'Walk in nature'],
};

export type HabitTemplate = { title: string; when: string; icon: IconName; pillar: Pillar; difficulty: Difficulty; days: number[]; time: string; why: string };

export const STARTER_HABITS: HabitTemplate[] = [
  { title: 'Train 30 min', when: 'After work · Mon, Wed, Fri', icon: 'dumbbell', pillar: 'body', difficulty: 'hard', days: [1, 3, 5], time: '18:00', why: 'Muscles adapt to gradual increases in load. Rest days are part of the plan.' },
  { title: 'Read 10 pages', when: 'After dinner · Daily', icon: 'book', pillar: 'mind', difficulty: 'medium', days: [0, 1, 2, 3, 4, 5, 6], time: '21:00', why: 'Short daily sessions are easier to keep than long weekly ones.' },
  { title: 'Phone away by 10:30 PM', when: 'Every night', icon: 'moon', pillar: 'discipline', difficulty: 'medium', days: [0, 1, 2, 3, 4, 5, 6], time: '22:30', why: 'Less late-night screen time protects your sleep, and sleep powers everything else.' },
  { title: 'Drink 2 L of water', when: 'Through the day', icon: 'droplet', pillar: 'wellness', difficulty: 'easy', days: [0, 1, 2, 3, 4, 5, 6], time: '12:00', why: 'Even mild dehydration can make you feel tired and less focused.' },
];

export type ChallengeDef = { id: string; name: string; tag: string; days: number; blurb: string; reward: number; pillar: Pillar; flagship?: boolean; premium?: boolean };

export const CHALLENGES: ChallengeDef[] = [
  { id: 'winter-arc', name: 'Winter Arc', tag: 'FLAGSHIP', days: 90, blurb: 'Sign your contract, follow your rules, check in daily. Nobody does it alone.', reward: 3000, pillar: 'discipline', flagship: true },
  { id: 'discipline-30', name: '30-Day Discipline', tag: '30 DAYS', days: 30, blurb: 'Fixed wake time, planned days, phone-free blocks.', reward: 900, pillar: 'discipline' },
  { id: 'growth-75', name: '75-Day Personal Growth', tag: '75 DAYS', days: 75, blurb: 'Your own rules, adjusted to your ability and recovery.', reward: 2200, pillar: 'growth' },
  { id: 'monk-mode', name: 'Monk Mode', tag: '30 DAYS', days: 30, blurb: 'Fewer distractions, deep focus, simple living.', reward: 900, pillar: 'mind' },
  { id: 'fitness', name: 'Fitness Transformation', tag: '60 DAYS', days: 60, blurb: 'Progressive training 3–5 days a week with recovery built in.', reward: 1600, pillar: 'body' },
  { id: 'study', name: 'Academic Excellence', tag: '30 DAYS', days: 30, blurb: 'Five focused study sessions a week, spaced review.', reward: 900, pillar: 'mind' },
  { id: 'spiritual', name: 'Spiritual Growth', tag: '30 DAYS', days: 30, blurb: 'Daily practice in your own tradition. Private, never ranked.', reward: 600, pillar: 'spirit' },
  { id: 'reset-7', name: '7-Day Reset', tag: '7 DAYS', days: 7, blurb: 'One small win a day to restart after a break.', reward: 200, pillar: 'wellness' },
];

export type RuleTemplate = { id: string; text: string; pillar: Pillar; perWeek: number };

export const ARC_RULES: RuleTemplate[] = [
  { id: 'workout', text: 'Work out 4 times a week (adjusted to my ability and recovery)', pillar: 'body', perWeek: 4 },
  { id: 'spirit', text: 'Daily time for spiritual growth', pillar: 'spirit', perWeek: 7 },
  { id: 'sport', text: 'Play a sport once a week', pillar: 'body', perWeek: 1 },
  { id: 'read', text: 'Read 50 pages a week', pillar: 'mind', perWeek: 5 },
  { id: 'study', text: '5 focused study or project sessions a week', pillar: 'growth', perWeek: 5 },
  { id: 'screens', text: 'No scrolling before 10 AM', pillar: 'discipline', perWeek: 7 },
  { id: 'wake', text: 'Wake up at the same time every day', pillar: 'discipline', perWeek: 7 },
  { id: 'urges', text: 'Reduce a compulsive habit I want to quit', pillar: 'wellness', perWeek: 7 },
];

export const WEEKLY_CHALLENGE = { title: 'Complete 4 workouts', detail: 'Week 3 community challenge · any kind of training counts', target: 4, reward: 120 };

export type QuestDef = { id: string; title: string; target: number; unit: string; icon: IconName; pillar: Pillar };
export const DAILY_QUESTS: QuestDef[] = [
  { id: 'q-habits', title: 'Complete 3 habits', target: 3, unit: 'habits', icon: 'check', pillar: 'discipline' },
  { id: 'q-priority', title: 'Finish all priority tasks', target: 1, unit: 'list', icon: 'flag', pillar: 'growth' },
  { id: 'q-checkin', title: 'Do your daily check-in', target: 1, unit: 'check-in', icon: 'message', pillar: 'social' },
];

export type AchievementDef = { id: string; name: string; detail: string; rarity: 'rare' | 'epic' | 'legendary' };
/** The first marks a new account works towards, in the order they usually come. */
export const STARTER_ACHIEVEMENTS = ['first-habit', 'first-step', 'full-day', 'three-days', 'week-strong', 'first-level'] as const;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'boss-first', name: 'Boss Slayer', detail: 'Defeat your first boss challenge', rarity: 'epic' },
  { id: 'first-habit', name: 'First Habit', detail: 'Create your first habit', rarity: 'rare' },
  { id: 'first-step', name: 'First Step', detail: 'Complete your first mission', rarity: 'rare' },
  { id: 'full-day', name: 'First Win', detail: 'Finish every planned habit in a day', rarity: 'rare' },
  { id: 'first-level', name: 'First Level Up', detail: 'Reach level 2', rarity: 'rare' },
  { id: 'comeback', name: 'Comeback', detail: 'Recover a missed day', rarity: 'rare' },
  { id: 'week-strong', name: 'Seven-Day Discipline', detail: 'Seven successful days in a row', rarity: 'epic' },
  { id: 'milestone', name: 'Milestone', detail: 'Reach a goal milestone', rarity: 'rare' },
  { id: 'goal-done', name: 'Goal Crusher', detail: 'Complete a goal', rarity: 'epic' },
  { id: 'rookie', name: 'Rookie', detail: 'Reach the Rookie rank', rarity: 'rare' },
  { id: 'grinder', name: 'Grinder', detail: 'Reach the Grinder rank', rarity: 'epic' },
  { id: 'contract', name: 'Signed', detail: 'Sign your Winter Arc contract', rarity: 'rare' },
  { id: 'month-strong', name: 'Iron Will', detail: '30-day streak', rarity: 'legendary' },
  { id: 'arc-complete', name: 'Arc Complete', detail: 'Finish a 90-day season', rarity: 'legendary' },
  { id: 'three-days', name: 'Three-Day Consistency', detail: 'Three successful days in a row', rarity: 'rare' },
  { id: 'first-workout', name: 'First Rep', detail: 'Log your first workout', rarity: 'rare' },
  { id: 'pr', name: 'New Best', detail: 'Beat a personal record', rarity: 'epic' },
  { id: 'pages-100', name: 'Hundred Pages', detail: 'Read 100 pages in ASCEND', rarity: 'rare' },
  { id: 'first-book', name: 'Cover to Cover', detail: 'Finish a whole book', rarity: 'epic' },
  { id: 'skill-first', name: 'Skill Unlocked', detail: 'Pass your first calisthenics step', rarity: 'rare' },
  { id: 'challenge-30', name: 'Thirty Strong', detail: '30 days into a challenge', rarity: 'epic' },
  { id: 'comeback-3', name: 'Rebuilt', detail: 'Finish a 3-day comeback', rarity: 'epic' },
  { id: 'back-on-it', name: 'Back On It', detail: 'Rebuild a habit streak to 3 days after a break', rarity: 'rare' },
  { id: 'streak-3', name: 'Spark', detail: '3-day streak on one habit', rarity: 'rare' },
  { id: 'streak-7', name: 'One Week', detail: '7-day streak on one habit', rarity: 'rare' },
  { id: 'streak-14', name: 'Two Weeks Deep', detail: '14-day streak on one habit', rarity: 'rare' },
  { id: 'streak-21', name: 'Three Weeks', detail: '21-day streak on one habit', rarity: 'epic' },
  { id: 'streak-30', name: 'One Month', detail: '30-day streak on one habit', rarity: 'epic' },
  { id: 'streak-180', name: 'Half Year', detail: '180-day streak on one habit', rarity: 'legendary' },
  { id: 'streak-60', name: 'Sixty Strong', detail: '60-day streak on one habit', rarity: 'epic' },
  { id: 'streak-90', name: 'Quarter Year', detail: '90-day streak on one habit', rarity: 'legendary' },
  { id: 'streak-365', name: 'Year of Showing Up', detail: '365-day streak on one habit', rarity: 'legendary' },
  { id: 'habit-30', name: 'Thirty Check-ins', detail: 'Complete one habit 30 times', rarity: 'rare' },
  { id: 'habit-100', name: 'Hundred Check-ins', detail: '100 habit check-ins in total', rarity: 'epic' },
  { id: 'perfect-week', name: 'Perfect Week', detail: 'Every scheduled habit done for 7 days', rarity: 'epic' },
  { id: 'the-promise', name: 'The Promise', detail: 'Sign a promise to your future self', rarity: 'rare' },
  { id: 'seven-kept', name: 'Seven Days Kept', detail: 'Show up 7 days in a row after making your promise', rarity: 'epic' },
  { id: 'first-proof', name: 'Show Your Work', detail: 'Record your first piece of proof', rarity: 'rare' },
  { id: 'weekly-review', name: 'Looking Back', detail: 'Complete a weekly transformation review', rarity: 'rare' },
  { id: 'letter-opened', name: 'Message Received', detail: 'Open a letter from your past self', rarity: 'epic' },
  { id: 'promise-30', name: 'Promise Kept · 30', detail: 'Reach the end of a 30-day promise', rarity: 'epic' },
  { id: 'promise-90', name: 'Promise Kept · 90', detail: 'Reach the end of a 90-day promise', rarity: 'legendary' },
  { id: 'promise-180', name: 'Promise Kept · 180', detail: 'Reach the end of a 180-day promise', rarity: 'legendary' },
  { id: 'promise-365', name: 'Promise Kept · 365', detail: 'Reach the end of a year-long promise', rarity: 'legendary' },
  // Break Bad Habits. Names stay general so a shared achievement never reveals which habit.
  { id: 'break-start', name: 'Taking Control', detail: 'Name a habit you want to change', rarity: 'rare' },
  { id: 'urge-first', name: 'Urge Surfer', detail: 'Ride out an urge with the urge tool', rarity: 'rare' },
  { id: 'urge-10', name: 'Steady Hand', detail: 'Handle 10 urges with the urge tool', rarity: 'epic' },
  { id: 'self-comeback', name: 'Got Back Up', detail: 'Back in control the day after a setback', rarity: 'rare' },
  { id: 'control-7', name: 'Seven Days in Control', detail: '7 days in a row in control of a habit you chose', rarity: 'rare' },
  { id: 'control-30', name: 'Thirty Days in Control', detail: '30 days in a row in control of a habit you chose', rarity: 'epic' },
  { id: 'control-90', name: 'Ninety Days in Control', detail: '90 days in a row in control of a habit you chose', rarity: 'legendary' },
  // Quit Counter. Same rule: the name never says what someone is quitting.
  { id: 'quit-start', name: 'A Clean Start', detail: 'Start a quit timer', rarity: 'rare' },
  { id: 'quit-24h', name: 'First 24 Hours', detail: 'Reach the 24-hour milestone on a quit timer', rarity: 'rare' },
  { id: 'quit-7', name: 'One Week Strong', detail: 'Reach 7 days on a quit timer', rarity: 'rare' },
  { id: 'quit-30', name: 'One Month Strong', detail: 'Reach 30 days on a quit timer', rarity: 'epic' },
  { id: 'quit-90', name: 'Ninety Days Strong', detail: 'Reach 90 days on a quit timer', rarity: 'epic' },
  { id: 'quit-365', name: 'One Year Strong', detail: 'Reach a full year on a quit timer', rarity: 'legendary' },
  { id: 'break-challenge', name: 'Self-Control Challenge', detail: 'Complete a self-control challenge', rarity: 'epic' },
  ...PATH_ACHIEVEMENTS,
];
/** Self-control achievements are personal: never auto-posted to friends' feeds. */
export const PRIVATE_ACHIEVEMENTS = new Set(['break-start', 'urge-first', 'urge-10', 'self-comeback', 'control-7', 'control-30', 'control-90', 'break-challenge', 'quit-start', 'quit-24h', 'quit-7', 'quit-30', 'quit-90', 'quit-365']);

/** Sample public profiles for leaderboards until the backend is connected. */


/** Focused channels: few on purpose so none of them die. */


import type { IconName } from '@/components/icon';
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

export type ChallengeDef = { id: string; name: string; tag: string; days: number; blurb: string; reward: number; participants: number; pillar: Pillar; flagship?: boolean; premium?: boolean };

export const CHALLENGES: ChallengeDef[] = [
  { id: 'winter-arc', name: 'Winter Arc', tag: 'FLAGSHIP', days: 90, blurb: 'Sign your contract, follow your rules, check in daily. Nobody does it alone.', reward: 3000, participants: 18420, pillar: 'discipline', flagship: true },
  { id: 'discipline-30', name: '30-Day Discipline', tag: '30 DAYS', days: 30, blurb: 'Fixed wake time, planned days, phone-free blocks.', reward: 900, participants: 9310, pillar: 'discipline' },
  { id: 'growth-75', name: '75-Day Personal Growth', tag: '75 DAYS', days: 75, blurb: 'Your own rules, adjusted to your ability and recovery.', reward: 2200, participants: 6120, pillar: 'growth' },
  { id: 'monk-mode', name: 'Monk Mode', tag: '30 DAYS', days: 30, blurb: 'Fewer distractions, deep focus, simple living.', reward: 900, participants: 4870, pillar: 'mind' },
  { id: 'fitness', name: 'Fitness Transformation', tag: '60 DAYS', days: 60, blurb: 'Progressive training 3–5 days a week with recovery built in.', reward: 1600, participants: 7740, pillar: 'body' },
  { id: 'study', name: 'Academic Excellence', tag: '30 DAYS', days: 30, blurb: 'Five focused study sessions a week, spaced review.', reward: 900, participants: 5210, pillar: 'mind' },
  { id: 'spiritual', name: 'Spiritual Growth', tag: '30 DAYS', days: 30, blurb: 'Daily practice in your own tradition. Private, never ranked.', reward: 600, participants: 3980, pillar: 'spirit' },
  { id: 'reset-7', name: '7-Day Reset', tag: '7 DAYS', days: 7, blurb: 'One small win a day to restart after a break.', reward: 200, participants: 12650, pillar: 'wellness' },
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

export const WEEKLY_CHALLENGE = { title: 'Complete 4 workouts', detail: 'Week 3 community challenge · any kind of training counts', target: 4, reward: 120, participants: 11284 };

export type QuestDef = { id: string; title: string; target: number; unit: string; icon: IconName; pillar: Pillar };
export const DAILY_QUESTS: QuestDef[] = [
  { id: 'q-habits', title: 'Complete 3 habits', target: 3, unit: 'habits', icon: 'check', pillar: 'discipline' },
  { id: 'q-priority', title: 'Finish all priority tasks', target: 1, unit: 'list', icon: 'flag', pillar: 'growth' },
  { id: 'q-checkin', title: 'Do your daily check-in', target: 1, unit: 'check-in', icon: 'message', pillar: 'social' },
];

export type AchievementDef = { id: string; name: string; detail: string; rarity: 'rare' | 'epic' | 'legendary' };
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'boss-first', name: 'Boss Slayer', detail: 'Defeat your first boss challenge', rarity: 'epic' },
  { id: 'first-step', name: 'First Step', detail: 'Complete your first habit', rarity: 'rare' },
  { id: 'full-day', name: 'Full Day', detail: 'Finish every planned habit in a day', rarity: 'rare' },
  { id: 'comeback', name: 'Comeback', detail: 'Recover a missed day', rarity: 'rare' },
  { id: 'week-strong', name: 'Week Strong', detail: '7-day streak', rarity: 'epic' },
  { id: 'milestone', name: 'Milestone', detail: 'Reach a goal milestone', rarity: 'rare' },
  { id: 'goal-done', name: 'Goal Crusher', detail: 'Complete a goal', rarity: 'epic' },
  { id: 'rookie', name: 'Rookie', detail: 'Reach the Rookie rank', rarity: 'rare' },
  { id: 'grinder', name: 'Grinder', detail: 'Reach the Grinder rank', rarity: 'epic' },
  { id: 'contract', name: 'Signed', detail: 'Sign your Winter Arc contract', rarity: 'rare' },
  { id: 'month-strong', name: 'Iron Will', detail: '30-day streak', rarity: 'legendary' },
  { id: 'arc-complete', name: 'Arc Complete', detail: 'Finish a 90-day season', rarity: 'legendary' },
  { id: 'three-days', name: 'Momentum', detail: 'Three days in a row', rarity: 'rare' },
  { id: 'first-workout', name: 'First Rep', detail: 'Log your first workout', rarity: 'rare' },
  { id: 'pr', name: 'New Best', detail: 'Beat a personal record', rarity: 'epic' },
  { id: 'pages-100', name: 'Hundred Pages', detail: 'Read 100 pages in ASCEND', rarity: 'rare' },
  { id: 'first-book', name: 'Cover to Cover', detail: 'Finish a whole book', rarity: 'epic' },
  { id: 'skill-first', name: 'Skill Unlocked', detail: 'Pass your first calisthenics step', rarity: 'rare' },
  { id: 'challenge-30', name: 'Thirty Strong', detail: '30 days into a challenge', rarity: 'epic' },
  { id: 'comeback-3', name: 'Rebuilt', detail: 'Finish a 3-day comeback', rarity: 'epic' },
];

/** Sample public profiles for leaderboards until the backend is connected. */
export const LEADERS = [
  { name: 'maya.builds', xp: 2840, level: 8, streak: 41, country: 'PK' },
  { name: 'omar_k', xp: 2710, level: 8, streak: 33, country: 'AE' },
  { name: 'jules.trains', xp: 2390, level: 7, streak: 28, country: 'US' },
  { name: 'sara.reads', xp: 2120, level: 7, streak: 52, country: 'GB' },
  { name: 'daniyal', xp: 1990, level: 7, streak: 19, country: 'PK' },
  { name: 'lena.arc', xp: 1760, level: 6, streak: 24, country: 'DE' },
  { name: 'ryo.focus', xp: 1520, level: 6, streak: 15, country: 'JP' },
  { name: 'amir.lift', xp: 1310, level: 6, streak: 12, country: 'PK' },
];

export const FRIENDS = [
  { name: 'daniyal', xp: 1990, level: 7, streak: 19, country: 'PK' },
  { name: 'amir.lift', xp: 1310, level: 6, streak: 12, country: 'PK' },
  { name: 'hiba.s', xp: 640, level: 4, streak: 9, country: 'PK' },
];

/** Focused channels: few on purpose so none of them die. */
export const CHANNELS = [
  { id: 'general', name: 'general', detail: 'Talk, memes, culture', icon: 'message' as IconName },
  { id: 'check-ins', name: 'daily-check-ins', detail: 'What you did, what’s next', icon: 'check' as IconName },
  { id: 'wins', name: 'wins-and-lessons', detail: 'Wins, setbacks, what you learned', icon: 'trophy' as IconName },
  { id: 'training', name: 'training', detail: 'Workouts and progress', icon: 'dumbbell' as IconName },
  { id: 'study', name: 'study-and-skills', detail: 'Study rooms, books, projects', icon: 'book' as IconName },
  { id: 'spirit', name: 'spiritual-growth', detail: 'Reflection and encouragement', icon: 'sparkles' as IconName },
];

export const SAMPLE_MESSAGES = [
  { from: 'maya.builds', text: 'Day 23 of my arc. 4/4 workouts this week for the first time 💪', ago: '12m', reactions: 18 },
  { from: 'omar_k', text: 'Missed yesterday. Did the comeback mission this morning — back on track.', ago: '9m', reactions: 24 },
  { from: 'sara.reads', text: 'Finished Atomic Habits. Best idea: make the habit obvious. Moving my book to my pillow tonight.', ago: '4m', reactions: 11 },
];

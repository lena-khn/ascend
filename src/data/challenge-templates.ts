import type { StreakRule, Track } from '@/lib/challenges';

// Ready-made challenges people can start from and adjust.
export type Template = { id: string; title: string; description: string; category: string; days: number; track: Exclude<Track, 'xp'>; minMinutes?: number; rules: string[]; proofRule?: string;
  restDays?: number[]; streakRule?: StreakRule; streakPercent?: number; xp: number };

export const TEMPLATES: Template[] = [
  { id: 'discipline-30', title: '30-Day Discipline Challenge', description: 'Keep one promise to yourself every day for 30 days.', category: 'discipline', days: 30, track: 'checkin', rules: ['Choose one daily promise and keep it', 'Check in honestly once a day', 'Missing a day is fine — come back the next'], xp: 300 },
  { id: 'workout-30', title: '30-Day Workout Challenge', description: 'Train every day. Walks, mobility and easy days count.', category: 'fitness', days: 30, track: 'workout', rules: ['Log your workout in the app', 'Rest days are training too', 'Stop if anything hurts'], restDays: [0], xp: 300 },
  { id: 'reading-30', title: '30-Day Reading Challenge', description: 'Read at least 20 minutes a day.', category: 'reading', days: 30, track: 'timed', minMinutes: 20, rules: ['Any book counts', 'Audiobooks count', 'Record your minutes'], xp: 300 },
  { id: 'no-snooze-30', title: '30-Day No-Snooze Challenge', description: 'Get up with the first alarm.', category: 'discipline', days: 30, track: 'checkin', rules: ['One alarm, no snooze', 'Check in after you get up'], xp: 300 },
  { id: 'morning-30', title: '30-Day Morning Routine Challenge', description: 'Complete your morning routine before 9:00.', category: 'productivity', days: 30, track: 'habit', rules: ['Finish your morning routine in the app', 'Keep it small enough to do every day'], xp: 300 },
  { id: 'calisthenics-30', title: '30-Day Calisthenics Challenge', description: 'Practise one bodyweight skill a day.', category: 'calisthenics', days: 30, track: 'workout', rules: ['Push-ups, pull-ups, holds — your level', 'Quality over reps'], restDays: [0], xp: 300 },
  { id: 'learning-30', title: '30-Day Learning Challenge', description: 'Learn something for 15 minutes and write one sentence about it.', category: 'learning', days: 30, track: 'reflection', rules: ['Study for at least 15 minutes', 'Write what you learned'], xp: 300 },
  { id: 'consistency-30', title: '30-Day Consistency Challenge', description: 'Show up most days. Small counts.', category: 'discipline', days: 30, track: 'habit', rules: ['Complete at least one habit a day', 'Small habits count'], streakRule: 'percent', streakPercent: 70, xp: 300 },
  { id: 'discipline-7', title: '7-Day Discipline Starter', description: 'A first week to build the habit of showing up.', category: 'beginner', days: 7, track: 'checkin', rules: ['Pick one small daily task', 'Check in once a day'], xp: 70 },
  // Self-control challenges to do with friends. Only "done today" is shared, never what the habit is about or any notes.
  { id: 'scroll-7', title: '7 Days Without Excessive Scrolling', description: 'Stay within your own scrolling limit for 7 days, together.', category: 'mindset', days: 7, track: 'checkin', rules: ['Set your own limit — it’s personal', 'Check in honestly once a day', 'A setback isn’t the end: come back the next day'], xp: 70 },
  { id: 'sleep-14', title: '14 Days of Better Sleep Habits', description: 'Screens down at your chosen time for 14 nights.', category: 'health', days: 14, track: 'checkin', rules: ['Pick your own screen curfew', 'Check in the next morning', 'Rest and honesty over perfection'], xp: 140 },
  { id: 'procrastination-30', title: '30 Days of Less Procrastination', description: 'Start your most important task first, every day.', category: 'productivity', days: 30, track: 'checkin', rules: ['Start the important thing before the easy things', 'Check in once a day', 'Missing a day is fine — come back the next'], streakRule: 'percent', streakPercent: 70, xp: 300 },
  { id: 'control-30', title: '30 Days of Better Self-Control', description: '30 days in control of a habit you chose to change. What it is stays private.', category: 'discipline', days: 30, track: 'checkin', rules: ['Everyone picks their own habit — no need to share it', 'Check in honestly once a day', 'Setbacks happen: record them privately and keep going'], streakRule: 'percent', streakPercent: 70, xp: 300 },
  { id: 'cold-14', title: '14-Day Cold Shower Challenge', description: 'End every shower cold for 30 seconds.', category: 'health', days: 14, track: 'proof', proofRule: 'A photo of your shower timer or a short clip. No faces needed.', rules: ['30 seconds minimum', 'Skip it if you are unwell'], xp: 140 },
];

export const DURATIONS = [7, 14, 21, 30, 60, 90] as const;
export const MILESTONE_OPTIONS = [3, 7, 14, 21, 30, 60, 90];
export const XP_OPTIONS = [0, 50, 100, 150, 200, 300]; // approved reward amounts (the server still caps them)

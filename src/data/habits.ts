import type { IconName } from '@/components/icon';
import { addDays, dateKey } from '@/lib/dates';
import { isFlexible, plannedOn, statuses, weekStart, type HabitHistory } from '@/lib/habits';
import type { Difficulty } from '@/lib/xp';
import type { Habit, HabitLog } from '@/store/app';
import type { Pillar } from '@/theme';

// Habit categories, suggestions and weekly habit challenges.

export type HabitCategory = { id: string; name: string; icon: IconName; pillar: Pillar };

/** Each category feeds a character stat and skill path through its pillar. */
export const HABIT_CATEGORIES: HabitCategory[] = [
  { id: 'fitness', name: 'Fitness', icon: 'dumbbell', pillar: 'body' },
  { id: 'health', name: 'Health', icon: 'droplet', pillar: 'wellness' },
  { id: 'study', name: 'Studying', icon: 'brain', pillar: 'mind' },
  { id: 'reading', name: 'Reading', icon: 'book', pillar: 'mind' },
  { id: 'discipline', name: 'Discipline', icon: 'shield', pillar: 'discipline' },
  { id: 'productivity', name: 'Productivity', icon: 'bolt', pillar: 'discipline' },
  { id: 'skincare', name: 'Skincare', icon: 'smile', pillar: 'social' },
  { id: 'sleep', name: 'Sleep', icon: 'moon', pillar: 'wellness' },
  { id: 'mind', name: 'Mental wellness', icon: 'heart', pillar: 'wellness' },
  { id: 'spirituality', name: 'Spirituality', icon: 'sparkles', pillar: 'spirit' },
  { id: 'social', name: 'Social', icon: 'users', pillar: 'social' },
  { id: 'finance', name: 'Finance', icon: 'wallet', pillar: 'growth' },
];
export const categoryById = (id?: string) => HABIT_CATEGORIES.find((c) => c.id === id);

export const HABIT_ICONS: IconName[] = ['dumbbell', 'flame', 'droplet', 'book', 'brain', 'pen', 'bolt', 'shield', 'target', 'smile', 'sun', 'moon', 'heart', 'sparkles', 'phoneoff', 'wallet', 'users', 'clock', 'star', 'globe'];

/** Soft, low-saturation colours that sit quietly on the grey glass surfaces. */
export const HABIT_COLORS = ['#F2F2F2', '#B9C3CF', '#7FC79C', '#7FB8CC', '#A69CD6', '#D495AD', '#D9A07A', '#D6B56A'] as const;

export type HabitSuggestion = { title: string; category: string; icon: IconName; difficulty: Difficulty; days: number[]; time: string; why: string; freq?: 'weekly'; perWeek?: number };

const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];

export const SUGGESTED_HABITS: HabitSuggestion[] = [
  // Fitness
  { title: 'Morning walk, 15 min', category: 'fitness', icon: 'sun', difficulty: 'easy', days: ALL, time: '07:00', why: 'Daylight and movement early make the rest of the day easier.' },
  { title: 'Strength training', category: 'fitness', icon: 'dumbbell', difficulty: 'hard', days: ALL, time: '18:00', why: 'Get stronger, week by week.', freq: 'weekly', perWeek: 3 },
  { title: '30 push-ups', category: 'fitness', icon: 'flame', difficulty: 'medium', days: ALL, time: '07:30', why: 'Small daily reps add up.' },
  { title: 'Stretch for 10 minutes', category: 'fitness', icon: 'heart', difficulty: 'easy', days: ALL, time: '21:30', why: 'Move better and recover faster.' },
  // Health
  { title: 'Drink 2 L of water', category: 'health', icon: 'droplet', difficulty: 'easy', days: ALL, time: '12:00', why: 'Stay hydrated throughout the day.' },
  { title: 'Eat a vegetable with every meal', category: 'health', icon: 'heart', difficulty: 'medium', days: ALL, time: '13:00', why: 'Feel better from the inside out.' },
  // Studying
  { title: 'Study block, 45 min', category: 'study', icon: 'brain', difficulty: 'hard', days: WEEKDAYS, time: '17:00', why: 'Focused blocks beat cramming.' },
  { title: 'Review flashcards', category: 'study', icon: 'target', difficulty: 'easy', days: ALL, time: '08:00', why: 'Spaced review makes memory stick.' },
  { title: 'Learn 10 new words', category: 'study', icon: 'globe', difficulty: 'easy', days: ALL, time: '20:00', why: 'A language is built one word at a time.' },
  // Reading
  { title: 'Read 20 pages', category: 'reading', icon: 'book', difficulty: 'medium', days: ALL, time: '21:30', why: 'Make learning a daily habit.' },
  { title: 'Read 10 minutes before bed', category: 'reading', icon: 'moon', difficulty: 'easy', days: ALL, time: '22:00', why: 'Swap the scroll for a page.' },
  // Discipline
  { title: 'Wake up at the same time', category: 'discipline', icon: 'clock', difficulty: 'medium', days: ALL, time: '06:30', why: 'A fixed start anchors the whole day.' },
  { title: 'Cold shower', category: 'discipline', icon: 'droplet', difficulty: 'medium', days: WEEKDAYS, time: '07:00', why: 'Do one hard thing before breakfast.' },
  { title: 'No phone for the first hour', category: 'discipline', icon: 'phoneoff', difficulty: 'medium', days: ALL, time: '07:00', why: 'Own your morning before the feed does.' },
  { title: 'Make my bed', category: 'discipline', icon: 'check', difficulty: 'easy', days: ALL, time: '07:00', why: 'A first win, done in one minute.' },
  // Productivity
  { title: 'Plan tomorrow', category: 'productivity', icon: 'pen', difficulty: 'easy', days: WEEKDAYS, time: '21:00', why: 'Wake up knowing the first step.' },
  { title: 'Deep work, 90 min', category: 'productivity', icon: 'bolt', difficulty: 'hard', days: WEEKDAYS, time: '09:00', why: 'Your best work needs uninterrupted time.' },
  { title: 'Inbox zero', category: 'productivity', icon: 'target', difficulty: 'easy', days: WEEKDAYS, time: '16:30', why: 'Close the day with a clear head.' },
  // Skincare
  { title: 'Morning skincare', category: 'skincare', icon: 'sun', difficulty: 'easy', days: ALL, time: '07:15', why: 'Cleanse, moisturise, sunscreen.' },
  { title: 'Night skincare', category: 'skincare', icon: 'moon', difficulty: 'easy', days: ALL, time: '22:00', why: 'Consistency beats any single product.' },
  // Sleep
  { title: 'Lights out by 23:00', category: 'sleep', icon: 'moon', difficulty: 'medium', days: ALL, time: '23:00', why: '7–9 hours makes everything else easier.' },
  { title: 'Screens off 30 min before bed', category: 'sleep', icon: 'phoneoff', difficulty: 'medium', days: ALL, time: '22:30', why: 'Let your brain wind down.' },
  // Mental wellness
  { title: 'Meditate 10 minutes', category: 'mind', icon: 'brain', difficulty: 'easy', days: ALL, time: '07:30', why: 'A calmer, clearer mind.' },
  { title: 'Journal 3 lines', category: 'mind', icon: 'pen', difficulty: 'easy', days: ALL, time: '21:45', why: 'Notice what went well.' },
  { title: 'Three things I’m grateful for', category: 'mind', icon: 'heart', difficulty: 'easy', days: ALL, time: '22:00', why: 'Train attention toward the good.' },
  // Spirituality
  { title: 'Prayer', category: 'spirituality', icon: 'sparkles', difficulty: 'easy', days: ALL, time: '06:30', why: 'Start the day connected.' },
  { title: 'Read scripture', category: 'spirituality', icon: 'book', difficulty: 'easy', days: ALL, time: '21:00', why: 'A few verses a day.' },
  { title: 'Act of kindness', category: 'spirituality', icon: 'heart', difficulty: 'easy', days: ALL, time: '12:00', why: 'Be good to someone today.', freq: 'weekly', perWeek: 3 },
  // Social
  { title: 'Message a friend', category: 'social', icon: 'users', difficulty: 'easy', days: ALL, time: '19:00', why: 'Relationships need small, regular care.', freq: 'weekly', perWeek: 3 },
  { title: 'Call family', category: 'social', icon: 'heart', difficulty: 'easy', days: [0], time: '18:00', why: 'Stay close to the people who matter.' },
  // Finance
  { title: 'Log my spending', category: 'finance', icon: 'wallet', difficulty: 'easy', days: ALL, time: '21:00', why: 'Awareness is the first step to saving.' },
  { title: 'No impulse buys', category: 'finance', icon: 'shield', difficulty: 'medium', days: ALL, time: '20:00', why: 'Wait 24 hours before buying anything non-essential.' },
];

// ---- Weekly habit challenge ------------------------------------------------------------
type ChallengeState = HabitHistory & { habits: Habit[]; habitLogs: Record<string, HabitLog> };
export type HabitChallenge = { id: string; title: string; detail: string; xp: number; progress: (s: ChallengeState, week: string) => { have: number; need: number } };

const daysOf = (week: string) => Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((d) => d <= dateKey());
const active = (s: ChallengeState) => s.habits.filter((h) => !h.archivedAt);

export const HABIT_CHALLENGES: HabitChallenge[] = [
  {
    id: 'steady', title: 'Steady hands', detail: 'Complete 80% of your scheduled habits this week.', xp: 60,
    progress: (s, week) => {
      const all = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((d) => !s.paused?.includes(d));
      let planned = 0; let done = 0;
      for (const d of all) for (const h of active(s)) if (plannedOn(h, d)) { planned++; if (s.completions[h.id]?.includes(d)) done++; }
      const need = Math.max(1, Math.ceil(planned * 0.8));
      return { have: Math.min(done, need), need };
    },
  },
  {
    id: 'perfect-days', title: 'Three perfect days', detail: 'Finish every scheduled habit on 3 days this week.', xp: 60,
    progress: (s, week) => ({ have: Math.min(3, daysOf(week).filter((d) => { const p = active(s).filter((h) => plannedOn(h, d)); return p.length > 0 && p.every((h) => s.completions[h.id]?.includes(d)); }).length), need: 3 }),
  },
  {
    id: 'reflect', title: 'Leave a trail', detail: 'Add a note to 4 check-ins this week. What worked? How did it feel?', xp: 50,
    progress: (s, week) => ({ have: Math.min(4, Object.entries(s.habitLogs).filter(([k, l]) => { const d = k.split(':')[1]; return d >= week && d <= addDays(week, 6) && !!l.note?.trim(); }).length), need: 4 }),
  },
  {
    id: 'unbroken', title: 'Unbroken week', detail: 'Keep one habit on every scheduled day this week (at least 4 days).', xp: 60,
    progress: (s, week) => {
      const days = daysOf(week);
      let best = 0;
      for (const h of active(s)) {
        if (isFlexible(h)) continue;
        const st = statuses(h, s, days);
        if (st.includes('missed')) continue;
        best = Math.max(best, st.filter((x) => x === 'done').length);
      }
      return { have: Math.min(4, best), need: 4 };
    },
  },
];

/** This week's challenge rotates every Monday. */
export function challengeOfWeek(date = dateKey()) {
  const week = weekStart(date);
  const n = Math.floor(new Date(week + 'T12:00:00').getTime() / (7 * 86_400_000));
  return { week, challenge: HABIT_CHALLENGES[n % HABIT_CHALLENGES.length] };
}

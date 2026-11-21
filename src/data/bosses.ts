import type { IconName } from '@/components/icon';
import type { PathId } from '@/data/paths';

// Boss challenges: big real goals split into stages. A boss day only counts when the real
// action is in your history. Every boss allows missed days, and none rewards overwork.

export type BossCheck = 'missions' | 'workout' | 'focus' | 'reading' | 'morning' | 'manual';
export type Boss = {
  id: string; name: string; icon: IconName; path: PathId;
  objective: string; daily: string; check: BossCheck;
  days: number; // window in days
  target: number; // days (or steps for manual) needed to win — always fewer than the window
  stages: string[];
  rewardXp: number; reward: string; // cosmetic id
  safety: string;
};

export const BOSSES: Boss[] = [
  { id: 'focus-7', name: 'The Distraction Wraith', icon: 'clock', path: 'productivity', objective: '7-Day Focus Challenge: one real focus block a day.', daily: 'Log at least one 25-minute focus session.', check: 'focus', days: 7, target: 6, stages: ['Break the habit of checking', 'Hold focus for a week'], rewardXp: 120, reward: 'frame-ice', safety: 'One rest day is allowed. Focus blocks over 90 minutes don’t count extra.' },
  { id: 'morning-21', name: 'The Snooze Golem', icon: 'sun', path: 'discipline', objective: 'Build a consistent morning routine in 21 days.', daily: 'Complete at least one mission before 10:00.', check: 'morning', days: 21, target: 17, stages: ['First week of mornings', 'Routine takes shape', 'Mornings on autopilot'], rewardXp: 200, reward: 'bg-dawn', safety: 'Keep your normal sleep. Waking earlier by cutting sleep doesn’t count as winning.' },
  { id: 'discipline-30', name: 'The Shadow of Excuses', icon: 'shield', path: 'discipline', objective: '30-Day Discipline Challenge: show up every day.', daily: 'Complete at least one mission.', check: 'missions', days: 30, target: 24, stages: ['Week 1: start', 'Week 2: steady', 'Week 3: the dip', 'Week 4: finish strong'], rewardXp: 300, reward: 'fx-blaze', safety: 'Up to 6 missed days are allowed. Missing a day never resets the fight.' },
  { id: 'fitness-30', name: 'The Iron Colossus', icon: 'dumbbell', path: 'strength', objective: '30-Day Fitness Challenge: train three times a week.', daily: 'Log a workout on training days.', check: 'workout', days: 30, target: 12, stages: ['Learn the movements', 'Build the base', 'Get stronger', 'Retest'], rewardXp: 300, reward: 't-iron', safety: 'Rest days are part of it. 12 sessions in 30 days wins — more doesn’t help.' },
  { id: 'first-book', name: 'The Unread Tome', icon: 'book', path: 'intelligence', objective: 'Finish your first book.', daily: 'Read a few pages.', check: 'reading', days: 45, target: 20, stages: ['Pick and start', 'Halfway', 'Last chapter'], rewardXp: 200, reward: 't-scholar', safety: 'Any pace counts. Finishing the book is the win.' },
  { id: 'pull-up', name: 'The Bar Guardian', icon: 'trophy', path: 'strength', objective: 'Complete your first pull-up.', daily: 'Practise your current progression step, then mark the stage when you pass it.', check: 'manual', days: 90, target: 4, stages: ['30 s dead hang', '10 s flexed-arm hang', '5 slow negatives', 'First full pull-up'], rewardXp: 250, reward: 'frame-bar', safety: 'Train it 2–3 times a week. Stop if your elbows or shoulders hurt.' },
];

export const bossById = (id: string) => BOSSES.find((b) => b.id === id);

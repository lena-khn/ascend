import { create } from 'zustand';

import type { Assessment } from '@/lib/plan';

type Draft = Assessment & {
  email: string;
  set: (p: Partial<Assessment & { email: string }>) => void;
  setIn: <K extends 'fitness' | 'study' | 'reading' | 'productivity'>(key: K, p: Partial<Assessment[K]>) => void;
  toggle: (key: 'goals' | 'blockers' | 'practices', value: string, max?: number) => void;
};

/** Onboarding answers. Only what's needed to personalise the plan; nothing sensitive is required. */
export const useDraft = create<Draft>((set, get) => ({
  email: '',
  age: '',
  name: '',
  lifestyle: '',
  occupation: '',
  minutes: 45,
  phoneHours: 4,
  goals: [],
  customGoal: '',
  fitness: { level: 'beginner', place: 'home', equipment: ['none'], days: 3 },
  study: { subject: '', level: 'some', minutes: 30 },
  reading: { topics: [], recent: '0' },
  productivity: { distractions: [], hardest: '', hours: 'evening' },
  faith: null,
  practices: [],
  futureSelf: '',
  blockers: [],
  set: (p) => set(p),
  setIn: (key, p) => set({ [key]: { ...get()[key], ...p } } as Partial<Draft>),
  toggle: (key, value, max = 99) => {
    const list = get()[key];
    if (list.includes(value)) set({ [key]: list.filter((x) => x !== value) } as Partial<Draft>);
    else if (list.length < max) set({ [key]: [...list, value] } as Partial<Draft>);
  },
}));

/** The order of onboarding questions, skipping assessments the chosen goals don't need. */
export function nextStep(current: string, goals: string[]): string {
  const need = (ids: string[]) => ids.some((g) => goals.includes(g));
  const order = [
    'about', 'goals',
    ...(need(['muscle', 'fitness', 'athletic']) ? ['assess-fitness'] : []),
    ...(need(['academics', 'skills', 'reading', 'thinking', 'money', 'productivity', 'procrastination', 'discipline']) ? ['assess-mind'] : []),
    ...(need(['spiritual']) ? ['faith'] : []),
    'ambition', 'time', 'insight-time', 'insight-now', 'building',
  ];
  const i = order.indexOf(current);
  return '/' + (order[i + 1] ?? 'your-plan');
}

export const TOTAL_STEPS = 9;

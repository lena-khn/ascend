import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Assessment } from '@/lib/plan';

type Draft = Assessment & {
  email: string;
  set: (p: Partial<Assessment & { email: string }>) => void;
  setIn: <K extends 'fitness' | 'study' | 'reading' | 'productivity'>(key: K, p: Partial<Assessment[K]>) => void;
  toggle: (key: 'goals' | 'blockers' | 'practices' | 'current', value: string, max?: number) => void;
  /** Load saved answers back in, to edit them later from Settings. */
  load: (a: Assessment) => void;
};

/**
 * Onboarding answers. Only what's needed to personalise the plan; nothing sensitive is required.
 * Saved on the device as you go, so closing the app mid-way doesn't lose anything.
 */
export const useDraft = create<Draft>()(persist((set, get) => ({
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
  schedule: { wake: '07:00', sleep: '23:00', busyFrom: '09:00', busyTo: '17:00', busyDays: 'weekdays' },
  current: [],
  horizons: { d30: '', d90: '', d365: '' },
  coach: 'supportive',
  limits: '',
  set: (p) => set(p),
  load: (a) => set({ ...a }),
  setIn: (key, p) => set({ [key]: { ...get()[key], ...p } } as Partial<Draft>),
  toggle: (key, value, max = 99) => {
    const list = get()[key] ?? [];
    if (list.includes(value)) set({ [key]: list.filter((x) => x !== value) } as Partial<Draft>);
    else if (list.length < max) set({ [key]: [...list, value] } as Partial<Draft>);
  },
}), {
  name: 'ascend-onboarding',
  storage: createJSONStorage(() => AsyncStorage),
  partialize: ({ set: _s, setIn: _si, toggle: _t, load: _l, ...rest }) => rest,
}));

/** The order of onboarding questions, skipping assessments the chosen goals don't need. */
export function nextStep(current: string, goals: string[]): string {
  const need = (ids: string[]) => ids.some((g) => goals.includes(g));
  const order = [
    'about', 'goals',
    ...(need(['muscle', 'fitness', 'athletic']) ? ['assess-fitness'] : []),
    ...(need(['academics', 'skills', 'reading', 'thinking', 'money', 'productivity', 'procrastination', 'discipline']) ? ['assess-mind'] : []),
    ...(need(['spiritual']) ? ['faith'] : []),
    'ambition', 'horizons', 'time', 'schedule', 'insight-time', 'insight-now', 'building',
  ];
  const i = order.indexOf(current);
  return '/' + (order[i + 1] ?? 'your-plan');
}

export const TOTAL_STEPS = 11;

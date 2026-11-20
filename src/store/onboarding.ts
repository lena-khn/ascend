import { create } from 'zustand';

import { STARTER_HABITS, type Faith } from '@/data/content';

type Draft = {
  name: string;
  email: string;
  areas: string[];
  faith: Faith | null;
  paths: string[];
  minutes: number;
  bestTimes: string[];
  wake: string;
  sleep: string;
  habitPicks: boolean[]; // aligned with STARTER_HABITS
  set: (p: Partial<Omit<Draft, 'set' | 'toggle'>>) => void;
  toggle: (key: 'areas' | 'paths' | 'bestTimes', value: string, max?: number) => void;
};

export const useDraft = create<Draft>((set, get) => ({
  name: '',
  email: '',
  areas: [],
  faith: null,
  paths: [],
  minutes: 30,
  bestTimes: ['Morning', 'Evening'],
  wake: '06:30',
  sleep: '23:00',
  habitPicks: STARTER_HABITS.map((_, i) => i < 3),
  set: (p) => set(p),
  toggle: (key, value, max = 99) => {
    const list = get()[key];
    if (list.includes(value)) set({ [key]: list.filter((x) => x !== value) } as Partial<Draft>);
    else if (list.length < max) set({ [key]: [...list, value] } as Partial<Draft>);
  },
}));

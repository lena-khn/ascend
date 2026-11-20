import type { IconName } from '@/components/icon';
import type { Pillar } from '@/theme';

// ---- Stats --------------------------------------------------------------------------
// Six public stats. Spiritual practice is tracked privately and is never turned into a stat.
export const STATS = [
  { id: 'physical', name: 'Physical', color: '#3DDC97' },
  { id: 'social', name: 'Social', color: '#4C8DFF' },
  { id: 'discipline', name: 'Discipline', color: '#FF5A4E' },
  { id: 'mental', name: 'Mental', color: '#F5C542' },
  { id: 'intellect', name: 'Intellect', color: '#FF8A3D' },
  { id: 'ambition', name: 'Ambition', color: '#9B6BFF' },
] as const;
export type StatId = (typeof STATS)[number]['id'];

export const PILLAR_STAT: Record<Pillar, StatId | null> = {
  body: 'physical', mind: 'intellect', discipline: 'discipline', wellness: 'mental', social: 'social', growth: 'ambition', spirit: null,
};

// ---- Goals --------------------------------------------------------------------------
export type GoalDef = { id: string; name: string; icon: IconName; pillar: Pillar; assess?: 'fitness' | 'study' | 'reading' | 'productivity' | 'spiritual' };

export const GOALS: GoalDef[] = [
  { id: 'muscle', name: 'Build muscle', icon: 'dumbbell', pillar: 'body', assess: 'fitness' },
  { id: 'fitness', name: 'Get fitter / lose fat', icon: 'flame', pillar: 'body', assess: 'fitness' },
  { id: 'athletic', name: 'Stronger & more athletic', icon: 'bolt', pillar: 'body', assess: 'fitness' },
  { id: 'grooming', name: 'Appearance & grooming', icon: 'smile', pillar: 'social' },
  { id: 'discipline', name: 'Be more disciplined', icon: 'shield', pillar: 'discipline', assess: 'productivity' },
  { id: 'thinking', name: 'Think sharper', icon: 'brain', pillar: 'mind', assess: 'reading' },
  { id: 'reading', name: 'Read more books', icon: 'book', pillar: 'mind', assess: 'reading' },
  { id: 'academics', name: 'Better grades', icon: 'target', pillar: 'mind', assess: 'study' },
  { id: 'skills', name: 'Learn a new skill', icon: 'star', pillar: 'growth', assess: 'study' },
  { id: 'career', name: 'Build a business or career', icon: 'trophy', pillar: 'growth' },
  { id: 'money', name: 'Understand money', icon: 'wallet', pillar: 'growth', assess: 'reading' },
  { id: 'confidence', name: 'Confidence & social skills', icon: 'users', pillar: 'social' },
  { id: 'wellbeing', name: 'Mental well-being', icon: 'heart', pillar: 'wellness' },
  { id: 'spiritual', name: 'Spiritual growth', icon: 'sparkles', pillar: 'spirit', assess: 'spiritual' },
  { id: 'productivity', name: 'Get more done', icon: 'check', pillar: 'discipline', assess: 'productivity' },
  { id: 'procrastination', name: 'Stop procrastinating', icon: 'clock', pillar: 'discipline', assess: 'productivity' },
  { id: 'routines', name: 'Better routines', icon: 'calendar', pillar: 'discipline' },
  { id: 'consistency', name: 'Be consistent', icon: 'refresh', pillar: 'discipline' },
];

export const BLOCKERS = ['Lack of discipline', 'Procrastination', 'Low motivation', 'Poor time management', 'Inconsistency', 'No clear direction', 'Distractions', 'Low confidence'];
export const LIFESTYLES = ['Student', 'Working full-time', 'Working part-time', 'Building a business', 'Between jobs', 'Parent / caregiver'];
export const AGE_RANGES = ['13–17', '18–22', '23–29', '30–39', '40+'] as const;
export const COMMITMENTS = [
  { id: 20, label: '15–30 minutes', sub: 'Small and steady. Great for starting.' },
  { id: 45, label: '30–60 minutes', sub: 'Room for one workout or study block.' },
  { id: 90, label: '1–2 hours', sub: 'Training plus learning most days.' },
  { id: 150, label: 'More than 2 hours', sub: 'Big season. Rest days still built in.' },
] as const;
export const DISTRACTIONS = ['Social media', 'Short videos', 'Games', 'Messaging', 'News', 'Streaming', 'Noise / people around'];

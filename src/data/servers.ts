import type { IconName } from '@/components/icon';

// Interest servers. Identity (name, icon, channels) lives here; members, activity and
// messages are real and come from the server.

export type Channel = { id: string; name: string; topic: string };
export type ChannelGroup = { name: string; channels: Channel[] };
export type Server = { id: string; name: string; icon: IconName; color: string; blurb: string; minXp?: number; groups: ChannelGroup[] };

const GENERAL: ChannelGroup = { name: 'General', channels: [
  { id: 'general-chat', name: 'general-chat', topic: 'Anything about the journey' },
  { id: 'introductions', name: 'introductions', topic: 'Say who you are and what you’re working on' },
  { id: 'daily-check-in', name: 'daily-check-in', topic: 'What you did today, honestly' },
  { id: 'motivation', name: 'motivation', topic: 'Lift someone up' },
] };
const MISSIONS: ChannelGroup = { name: 'Missions', channels: [
  { id: 'daily-missions', name: 'daily-missions', topic: 'Today’s missions and how they went' },
  { id: 'weekly-challenges', name: 'weekly-challenges', topic: 'This week’s challenge' },
  { id: 'mission-completions', name: 'mission-completions', topic: 'Post your wins' },
  { id: 'accountability', name: 'accountability', topic: 'Find a partner, keep each other honest' },
] };
const FITNESS: ChannelGroup = { name: 'Fitness', channels: [
  { id: 'gym', name: 'gym', topic: 'Lifting, programs, form checks' },
  { id: 'calisthenics', name: 'calisthenics', topic: 'Bodyweight skills and progressions' },
  { id: 'workout-progress', name: 'workout-progress', topic: 'Log sessions and PRs' },
  { id: 'fitness-advice', name: 'fitness-advice', topic: 'Questions — no medical advice' },
] };
const COMMUNITY: ChannelGroup = { name: 'Community', channels: [
  { id: 'achievements', name: 'achievements', topic: 'Share what you unlocked' },
  { id: 'questions', name: 'questions', topic: 'Ask anything' },
  { id: 'help-and-support', name: 'help-and-support', topic: 'Struggling? Someone here gets it' },
  { id: 'off-topic', name: 'off-topic', topic: 'Everything else, kindly' },
] };

const topic = (id: string, name: string, t: string): ChannelGroup => ({ name, channels: [{ id, name: id, topic: t }] });

export const SERVERS: Server[] = [
  { id: 'global', name: 'Global Community', icon: 'globe', color: '#FFFFFF', blurb: 'Everyone, everywhere, levelling up.', groups: [GENERAL, MISSIONS, FITNESS, COMMUNITY] },
  { id: 'beginners', name: 'Beginner Community', icon: 'sun', color: '#B0B0B0', blurb: 'New here? Start here. No question is too small.', groups: [GENERAL, MISSIONS, COMMUNITY] },
  { id: 'fitness', name: 'Fitness', icon: 'heart', color: '#7FB8A3', blurb: 'Getting fit, steadily and safely.', groups: [GENERAL, FITNESS, COMMUNITY] },
  { id: 'gym', name: 'Gym & Bodybuilding', icon: 'dumbbell', color: '#BDBDBD', blurb: 'Programs, progress and form.', groups: [GENERAL, FITNESS, topic('nutrition', 'Nutrition', 'Eating for training — no extreme diets')] },
  { id: 'calisthenics', name: 'Calisthenics', icon: 'trophy', color: '#9CC28E', blurb: 'Pull-ups, muscle-ups, handstands.', groups: [GENERAL, FITNESS, topic('skill-progressions', 'Skills', 'Your current step and what’s next')] },
  { id: 'discipline', name: 'Discipline', icon: 'shield', color: '#D6D6D6', blurb: 'Routines, consistency and keeping your word.', groups: [GENERAL, MISSIONS, COMMUNITY] },
  { id: 'intelligence', name: 'Intelligence & Reading', icon: 'book', color: '#A69CD6', blurb: 'Books, study and learning.', groups: [GENERAL, topic('book-club', 'Reading', 'What are you reading?'), topic('study-room', 'Study', 'Focus sessions and study help'), COMMUNITY] },
  { id: 'productivity', name: 'Productivity', icon: 'clock', color: '#7FB8CC', blurb: 'Deep work and getting things done.', groups: [GENERAL, MISSIONS, topic('focus-sessions', 'Focus', 'Start a focus block together')] },
  { id: 'business', name: 'Business & Money', icon: 'wallet', color: '#D6B56A', blurb: 'Careers, side projects and money skills.', groups: [GENERAL, topic('projects', 'Projects', 'Ship things, get feedback'), topic('money', 'Money', 'Budgeting and saving — not financial advice')] },
  { id: 'confidence', name: 'Confidence', icon: 'users', color: '#D9A07A', blurb: 'Social skills and speaking up.', groups: [GENERAL, topic('brave-wins', 'Wins', 'The brave thing you did today'), COMMUNITY] },
  { id: 'appearance', name: 'Appearance & Grooming', icon: 'smile', color: '#D495AD', blurb: 'Skincare, grooming, style — kind feedback only.', groups: [GENERAL, topic('routines', 'Routines', 'Your grooming and skincare routine'), topic('style', 'Style', 'Outfits and presentation — no rating people'), COMMUNITY] },
  { id: 'spiritual', name: 'Spiritual Growth', icon: 'sparkles', color: '#B0B4D6', blurb: 'Faith and reflection, respectfully, any tradition.', groups: [GENERAL, topic('reflections', 'Reflection', 'Share only what you’re comfortable sharing')] },
  { id: 'winter-arc', name: 'Winter Arc', icon: 'flame', color: '#9E9E9E', blurb: 'The season of quiet work.', groups: [GENERAL, MISSIONS, FITNESS] },
  { id: 'advanced', name: 'Advanced Players', icon: 'crown', color: '#E8E8E8', blurb: 'For players past 7,000 XP: mentor, lead, go deeper.', minXp: 7000, groups: [GENERAL, MISSIONS, topic('mentoring', 'Mentoring', 'Help newer players')] },
];

export const serverById = (id: string) => SERVERS.find((s) => s.id === id);

// Which servers fit which skill paths (used for "Recommended for you"; computed on the device).
const FIT: Record<string, string[]> = {
  strength: ['fitness', 'gym', 'calisthenics'], discipline: ['discipline', 'winter-arc'], intelligence: ['intelligence'], confidence: ['confidence'],
  appearance: ['appearance'], productivity: ['productivity'], wealth: ['business'], spirituality: ['spiritual'], resilience: ['discipline'], creativity: ['productivity'],
};
export function recommendServers(interests: string[], joined: string[], level = 1) {
  const picks = [...new Set(interests.flatMap((i) => FIT[i] ?? []))];
  const base = level < 5 ? ['beginners', ...picks] : picks.length ? picks : ['global', 'discipline'];
  return base.filter((id) => !joined.includes(id)).map(serverById).filter(Boolean).slice(0, 4) as Server[];
}

// Choices for servers people create.
export const SERVER_ICONS: IconName[] = ['globe', 'dumbbell', 'book', 'brain', 'flame', 'sun', 'moon', 'heart', 'shield', 'trophy', 'clock', 'wallet', 'sparkles', 'users', 'star', 'target'];
export const SERVER_COLORS = ['#BDBDBD', '#7FB8A3', '#9CC28E', '#7FB8CC', '#A69CD6', '#D6B56A', '#D9A07A', '#D495AD', '#B0B4D6', '#FFFFFF'];

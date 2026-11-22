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
  { id: 'global', name: 'Global Community', icon: 'globe', color: '#1F2024', blurb: 'Everyone, everywhere, levelling up.', groups: [GENERAL, MISSIONS, FITNESS, COMMUNITY] },
  { id: 'beginners', name: 'Beginner Community', icon: 'sun', color: '#6B7079', blurb: 'New here? Start here. No question is too small.', groups: [GENERAL, MISSIONS, COMMUNITY] },
  { id: 'fitness', name: 'Fitness', icon: 'heart', color: '#4F8A74', blurb: 'Getting fit, steadily and safely.', groups: [GENERAL, FITNESS, COMMUNITY] },
  { id: 'gym', name: 'Gym & Bodybuilding', icon: 'dumbbell', color: '#4A4E58', blurb: 'Programs, progress and form.', groups: [GENERAL, FITNESS, topic('nutrition', 'Nutrition', 'Eating for training — no extreme diets')] },
  { id: 'calisthenics', name: 'Calisthenics', icon: 'trophy', color: '#6E8F5F', blurb: 'Pull-ups, muscle-ups, handstands.', groups: [GENERAL, FITNESS, topic('skill-progressions', 'Skills', 'Your current step and what’s next')] },
  { id: 'discipline', name: 'Discipline', icon: 'shield', color: '#3A3D44', blurb: 'Routines, consistency and keeping your word.', groups: [GENERAL, MISSIONS, COMMUNITY] },
  { id: 'intelligence', name: 'Intelligence & Reading', icon: 'book', color: '#6F67A3', blurb: 'Books, study and learning.', groups: [GENERAL, topic('book-club', 'Reading', 'What are you reading?'), topic('study-room', 'Study', 'Focus sessions and study help'), COMMUNITY] },
  { id: 'productivity', name: 'Productivity', icon: 'clock', color: '#4E8698', blurb: 'Deep work and getting things done.', groups: [GENERAL, MISSIONS, topic('focus-sessions', 'Focus', 'Start a focus block together')] },
  { id: 'business', name: 'Business & Money', icon: 'wallet', color: '#A88328', blurb: 'Careers, side projects and money skills.', groups: [GENERAL, topic('projects', 'Projects', 'Ship things, get feedback'), topic('money', 'Money', 'Budgeting and saving — not financial advice')] },
  { id: 'confidence', name: 'Confidence', icon: 'users', color: '#B27A4E', blurb: 'Social skills and speaking up.', groups: [GENERAL, topic('brave-wins', 'Wins', 'The brave thing you did today'), COMMUNITY] },
  { id: 'spiritual', name: 'Spiritual Growth', icon: 'sparkles', color: '#7E7A9A', blurb: 'Faith and reflection, respectfully, any tradition.', groups: [GENERAL, topic('reflections', 'Reflection', 'Share only what you’re comfortable sharing')] },
  { id: 'winter-arc', name: 'Winter Arc', icon: 'flame', color: '#5E636D', blurb: 'The season of quiet work.', groups: [GENERAL, MISSIONS, FITNESS] },
  { id: 'advanced', name: 'Advanced Players', icon: 'crown', color: '#B8892B', blurb: 'For players past 7,000 XP: mentor, lead, go deeper.', minXp: 7000, groups: [GENERAL, MISSIONS, topic('mentoring', 'Mentoring', 'Help newer players')] },
];

export const serverById = (id: string) => SERVERS.find((s) => s.id === id);

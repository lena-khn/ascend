// Sample community content shown until accounts sync. Clearly marked as preview in the UI.

export type Group = { id: string; name: string; goal: string; members: number; checkedIn: number; private: boolean; tag: 'fitness' | 'study' | 'discipline' | 'business' | 'arc' };

export const GROUPS: Group[] = [
  { id: 'dawn', name: '5 AM Club', goal: 'Wake at 5–6 AM and plan the day', members: 8, checkedIn: 6, private: false, tag: 'discipline' },
  { id: 'iron', name: 'Iron Pod', goal: '4 workouts a week, post your sessions', members: 7, checkedIn: 5, private: false, tag: 'fitness' },
  { id: 'deep', name: 'Deep Work Crew', goal: '5 focus blocks a week', members: 6, checkedIn: 3, private: false, tag: 'study' },
  { id: 'build', name: 'Builders', goal: 'Ship one thing every week', members: 5, checkedIn: 2, private: false, tag: 'business' },
  { id: 'arc90', name: 'Winter Arc Squad', goal: '90 days, daily check-ins', members: 8, checkedIn: 7, private: false, tag: 'arc' },
];

export const FEED = [
  { id: 'f1', from: 'maya.builds', kind: 'workout', text: 'Week 3 of Upper/Lower. Bench up 5 kg since I started. Slow progress is still progress.', ago: '18m', reactions: 31, comments: 4 },
  { id: 'f2', from: 'omar_k', kind: 'checkin', text: 'Missed yesterday. Did the comeback mission at 7 AM — 10-minute walk and planned the day. Back on it.', ago: '42m', reactions: 57, comments: 9 },
  { id: 'f3', from: 'sara.reads', kind: 'study', text: 'Finished Make It Stick. Switched from rereading to self-testing. My quiz scores went up this week.', ago: '1h', reactions: 22, comments: 3 },
  { id: 'f4', from: 'daniyal', kind: 'win', text: 'Level 7. First time I’ve kept a routine for a full month.', ago: '3h', reactions: 64, comments: 12 },
];

export const GROUP_CHECKINS = [
  { from: 'omar_k', text: 'Gym ✓ · 20 pages ✓ · Next: sleep by 11.' },
  { from: 'lena.arc', text: 'Struggled with scrolling after dinner. Phone goes in the kitchen tonight.' },
  { from: 'ryo.focus', text: '3 focus blocks done. Biggest win: started the hard task first.' },
];

export const LEADER_CATEGORIES = ['Overall', 'Fitness', 'Study', 'Challenges'] as const;

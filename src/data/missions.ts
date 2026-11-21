// What every mission means in practice. Keyed by plan action id. Each one answers:
// what to do, why, how, how long, what counts as done, and a shorter version for busy days.

export type MissionInfo = {
  why: string;
  steps: string[];
  done: string; // completion criteria
  short: { title: string; minutes: number };
  levels?: { beginner: string; intermediate: string; advanced: string };
};

export const MISSION_INFO: Record<string, MissionInfo> = {
  workout: {
    why: 'Strength and fitness grow when training is regular and progressively harder, with rest in between.',
    steps: ['Warm up for 5 minutes (easy cardio and joint circles)', 'Follow today’s program in order', 'Log every set; leave 1–3 reps in the tank', 'Stretch or walk for 3 minutes after'],
    done: 'All planned sets logged in the workout screen.',
    short: { title: 'Express workout', minutes: 15 },
    levels: { beginner: '2 sets of each exercise, easier variations', intermediate: 'Full program as written', advanced: 'Full program, add one set to the first exercise' },
  },
  steps: {
    why: 'Daily walking improves heart health, mood and recovery, and it’s the easiest movement to keep.',
    steps: ['Phone in pocket, screen off', 'Walk at a pace where you can still talk', 'Outside if you can, for daylight'],
    done: 'You walked for the full time.',
    short: { title: 'Walk 10 minutes', minutes: 10 },
  },
  read: {
    why: 'Reading a little every day adds up to several books a year and builds focus.',
    steps: ['Open today’s book', 'Phone face down', 'Read until you hit the page count', 'Log your pages and one note'],
    done: 'Pages logged in Reading.',
    short: { title: 'Read 3 pages', minutes: 5 },
  },
  study: {
    why: 'Testing yourself and spacing practice beats rereading for long-term memory.',
    steps: ['Pick one topic', 'Phone in another room, start the timer', 'Study, then close the notes and test yourself', 'Write down what you got wrong'],
    done: 'The focus timer finished (15+ minutes).',
    short: { title: 'Study 15 minutes', minutes: 15 },
    levels: { beginner: '15 minutes, one topic', intermediate: '30–45 minutes with self-testing', advanced: 'Two blocks with a 5-minute break' },
  },
  focus: {
    why: 'One protected block of deep work moves your most important task further than a day of scattered effort.',
    steps: ['Put your phone away (another room is best)', 'Choose one important task and write it down', 'Start the 25-minute timer', 'Work only on that task until the timer ends'],
    done: 'The 25-minute focus timer finished.',
    short: { title: 'Focus 10 minutes', minutes: 10 },
    levels: { beginner: '15 minutes', intermediate: '25 minutes', advanced: '50 minutes' },
  },
  plan: {
    why: 'Deciding your priorities before the day starts stops you drifting into whatever is loudest.',
    steps: ['Open the planner', 'Write your top 1–3 priorities', 'Put the hardest one first'],
    done: 'At least one priority added for today.',
    short: { title: 'Write your #1 priority', minutes: 1 },
  },
  shutdown: {
    why: 'Less screen time before bed helps you fall asleep and wake up with energy.',
    steps: ['Charge your phone outside the bedroom or across the room', 'Set tomorrow’s alarm first', 'Read, stretch or talk instead'],
    done: 'Phone away 30 minutes before sleep.',
    short: { title: 'Phone away 15 min before bed', minutes: 1 },
  },
  breathe: {
    why: 'Slow breathing with longer out-breaths helps your body settle when stressed.',
    steps: ['Sit comfortably', 'Breathe in for 4 seconds', 'Breathe out for 6 seconds', 'Repeat for the full time'],
    done: 'Breathing timer finished.',
    short: { title: '1 minute of slow breathing', minutes: 1 },
  },
  social: {
    why: 'Confidence grows from small, repeated social wins, not from waiting to feel ready.',
    steps: ['Pick one: start a chat, ask a question, or give a genuine compliment', 'Do it today', 'Note how it went in your check-in'],
    done: 'You did the conversation (it doesn’t have to go perfectly).',
    short: { title: 'Say hello to one new person', minutes: 2 },
  },
  groom: {
    why: 'A simple daily routine keeps skin and appearance healthy and helps you feel ready for the day.',
    steps: ['Cleanse your face', 'Moisturise', 'Sunscreen if you’re going out', 'Brush hair and check posture'],
    done: 'All steps done this morning.',
    short: { title: 'Wash face + moisturise', minutes: 2 },
  },
  project: {
    why: 'Careers and businesses are built from consistent sessions of real work, not plans.',
    steps: ['Open your project', 'Pick the next concrete step', 'Work for the full session, then write what’s next'],
    done: 'Session finished and next step written.',
    short: { title: 'Project: 15-minute push', minutes: 15 },
  },
};

const SPIRIT: MissionInfo = {
  why: 'A small, regular practice in your own tradition builds calm, gratitude and character.',
  steps: ['Choose a quiet moment', 'Do your practice', 'Optionally note one thought in your private journal'],
  done: 'Practice done. This is private and never ranked.',
  short: { title: 'A short moment of practice', minutes: 3 },
};

/** Info for a mission id, including spiritual practices (`spirit-N`). */
export function missionInfo(id?: string): MissionInfo | null {
  if (!id) return null;
  if (id.startsWith('spirit')) return SPIRIT;
  return MISSION_INFO[id] ?? null;
}

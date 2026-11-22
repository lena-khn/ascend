// What every mission means in practice. Keyed by plan action id. Each one answers:
// what to do, why, how, how long, what counts as done, and a shorter version for busy days.

export type MissionInfo = {
  why: string;
  steps: string[];
  done: string; // completion criteria
  short: { title: string; minutes: number };
  levels?: { beginner: string; intermediate: string; advanced: string };
  learn?: Learn; // a 30-second lesson before or after doing it
};

export type Learn = { cards: string[]; quiz?: { q: string; options: string[]; answer: number; explain: string } };

/** Short, practical lessons. General guidance only, never medical, legal or financial advice. */
export const LESSONS: Record<string, Learn> = {
  workout: { cards: ['Muscles grow from repeated, gradually harder training — plus rest.', 'Leave 1–3 reps “in the tank” on most sets. Form first, weight second.', 'Soreness isn’t the goal. Getting a little stronger each week is.'],
    quiz: { q: 'What makes strength grow over weeks?', options: ['Training until you can’t move', 'Gradually harder sessions with rest between', 'Changing exercises every day'], answer: 1, explain: 'Progressive overload plus recovery is what builds strength.' } },
  steps: { cards: ['Walking is the easiest movement to keep for life.', 'A brisk pace — you can talk, but not sing — is enough.', 'Daylight walks also help you sleep at night.'] },
  read: { cards: ['Reading a little every day beats a big session once a month.', 'After reading, say one idea back in your own words. That makes it stick.', 'Leave the phone in another room while you read.'],
    quiz: { q: 'Best way to remember what you read?', options: ['Re-read it three times', 'Explain one idea in your own words', 'Highlight every page'], answer: 1, explain: 'Recalling an idea yourself strengthens memory far more than re-reading.' } },
  study: { cards: ['Testing yourself beats re-reading. Close the book and recall.', 'Spread practice over days instead of cramming.', 'Mix different problem types in one session.'],
    quiz: { q: 'Which study method works best?', options: ['Re-reading notes', 'Self-testing from memory', 'Copying the textbook'], answer: 1, explain: 'Retrieval practice — testing yourself — is one of the best-supported study methods.' } },
  focus: { cards: ['Pick one task before you start. Just one.', 'Phone in another room — even face-down on the desk distracts.', 'When your mind wanders, note it and come back. That’s the training.'],
    quiz: { q: 'Where should your phone be during a focus block?', options: ['Face down on the desk', 'In another room', 'In your hand, on silent'], answer: 1, explain: 'Even a visible phone pulls attention. Out of sight works best.' } },
  plan: { cards: ['Write the 1–3 things that matter most today.', 'Put the hardest one first, while your energy is high.', 'A short list you finish beats a long one you don’t.'] },
  shutdown: { cards: ['Screens late at night push sleep back.', 'Put the phone away 30 minutes before bed.', 'Swap it for a book, stretching or planning tomorrow.'] },
  breathe: { cards: ['Slow breathing — longer out than in — calms your body.', 'Try 4 seconds in, 6 seconds out.', 'Five minutes is enough to feel a difference.'] },
  social: { cards: ['Confidence is built by doing, in small steps.', 'Start small: a question, a compliment, a hello.', 'Most people think about themselves far more than they judge you.'],
    quiz: { q: 'How is social confidence built?', options: ['Waiting until you feel confident', 'Small brave actions, repeated', 'Avoiding awkward moments'], answer: 1, explain: 'Confidence follows action. Small, repeated steps make it easier each time.' } },
  groom: { cards: ['A simple routine done daily beats an expensive one done rarely.', 'Cleanse, moisturise, and use sunscreen in the day.', 'Sleep and water show on your skin too.'] },
  project: { cards: ['Spend less than you earn, and save the difference first.', 'An emergency fund protects you from small disasters becoming big ones.', 'Track spending for two weeks — you’ll spot easy wins.'],
    quiz: { q: 'What’s a smart first money habit?', options: ['Saving what’s left at month end', 'Saving a set amount first, then spending', 'Investing everything at once'], answer: 1, explain: '“Pay yourself first” makes saving automatic. (General education, not financial advice.)' } },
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
/** The lesson for a mission, if it has one. */
export const lessonFor = (mission?: string) => (mission ? LESSONS[mission] : undefined);

export function missionInfo(id?: string): MissionInfo | null {
  if (!id) return null;
  if (id.startsWith('spirit')) return SPIRIT;
  return MISSION_INFO[id] ?? null;
}

import type { IconName } from '@/components/icon';

// "Feeling low?" and Comeback Mode. One small action, a timer, then the choice to continue
// or rest. Language is direct but never attacks the person. Severe distress stops the flow.

export type ResetAction = { title: string; minutes: number; steps: string[]; icon: IconName };
export type Situation = { id: string; label: string; actions: ResetAction[]; tone: Record<'direct' | 'supportive' | 'calm', string> };

const walk: ResetAction = { title: 'Walk for 5 minutes', minutes: 5, steps: ['Phone in your pocket, screen off', 'Easy pace, look around', 'Notice 3 things you can see'], icon: 'sun' };
const breathe: ResetAction = { title: 'Five slow breaths, then 2 minutes of calm', minutes: 3, steps: ['Breathe in for 4 seconds', 'Breathe out for 6 seconds', 'Repeat; let your shoulders drop'], icon: 'heart' };
const desk: ResetAction = { title: 'Clear your desk for 2 minutes', minutes: 2, steps: ['Put away three things', 'Throw away rubbish', 'Leave only what you need next'], icon: 'check' };
const fiveMin: ResetAction = { title: 'Start one task for just 5 minutes', minutes: 5, steps: ['Pick the smallest piece', 'Phone in another room', 'Stop after 5 minutes if you want'], icon: 'clock' };
const pushups: ResetAction = { title: 'Five comfortable push-ups', minutes: 2, steps: ['Use a wall or bench if the floor is too hard', 'Slow and controlled', 'Stop if anything hurts'], icon: 'dumbbell' };
const water: ResetAction = { title: 'Drink a glass of water and get daylight', minutes: 3, steps: ['A full glass of water', 'Step outside or open a window', 'Two minutes of natural light'], icon: 'droplet' };
const write: ResetAction = { title: 'Write down what’s bothering you', minutes: 4, steps: ['Write it in plain words', 'Circle the part you can control', 'Write one next step'], icon: 'edit' };
const face: ResetAction = { title: 'Quick fresh-up', minutes: 4, steps: ['Wash your face with cool water', 'Moisturise; a gentle face massage feels good', 'Brush your hair, stand tall'], icon: 'smile' };
const tomorrow: ResetAction = { title: 'Set up tomorrow', minutes: 4, steps: ['Lay out tomorrow’s clothes', 'Write tomorrow’s top priority', 'Set one alarm for it'], icon: 'calendar' };
const phone: ResetAction = { title: 'Phone away for 10 minutes', minutes: 10, steps: ['Put it in another room', 'Do one useful thing', 'Notice the urge, let it pass'], icon: 'phoneoff' };
const mobility: ResetAction = { title: 'Short mobility session', minutes: 5, steps: ['Neck and shoulder circles', 'Hip openers and a gentle squat hold', 'Reach overhead and breathe'], icon: 'dumbbell' };

export const LOW_MOODS: Situation[] = [
  { id: 'tired', label: 'Tired', actions: [water, walk], tone: { direct: 'Tired is information, not an excuse or a verdict. Fix the basics first.', supportive: 'Being tired is real. Let’s give your body what it needs.', calm: 'Slow down. Water, light, and a breath.' } },
  { id: 'unmotivated', label: 'Unmotivated', actions: [fiveMin, desk, pushups], tone: { direct: 'Motivation follows action. Start with five minutes.', supportive: 'You don’t need to feel ready. Just begin small.', calm: 'One tiny step is enough for now.' } },
  { id: 'stressed', label: 'Stressed', actions: [breathe, walk, write], tone: { direct: 'Get it out of your head and onto paper. Then pick one thing.', supportive: 'That sounds like a lot. Let’s calm your body first.', calm: 'Breathe out longer than you breathe in.' } },
  { id: 'anxious', label: 'Anxious', actions: [breathe, write], tone: { direct: 'Name what you’re worried about. Then decide the next small step.', supportive: 'Anxiety is uncomfortable, and it passes. Let’s slow things down.', calm: 'You are safe right now. Just breathe.' } },
  { id: 'distracted', label: 'Distracted', actions: [phone, fiveMin], tone: { direct: 'Remove the distraction. Don’t rely on willpower.', supportive: 'Everyone gets pulled away. Let’s make it easier to focus.', calm: 'Put the phone down. Start small.' } },
  { id: 'sad', label: 'Sad', actions: [walk, write], tone: { direct: 'You don’t have to fix everything. Do one kind thing for yourself.', supportive: 'It’s okay to feel sad. Be gentle with yourself today.', calm: 'A little air and movement can help.' } },
  { id: 'bored', label: 'Bored', actions: [pushups, desk, fiveMin], tone: { direct: 'Boredom is energy with nowhere to go. Use it.', supportive: 'Let’s turn this into a small win.', calm: 'Pick one small, useful thing.' } },
  { id: 'low-energy', label: 'Low energy', actions: [water, mobility], tone: { direct: 'Check the basics: water, food, light, sleep.', supportive: 'Your body might need care, not pushing.', calm: 'Gentle movement, then rest if you need it.' } },
  { id: 'appearance', label: 'Want a fresh-up', actions: [face], tone: { direct: 'Five minutes. Look after yourself.', supportive: 'Taking care of yourself is a good place to start.', calm: 'A small reset for how you feel.' } },
];

export const COMEBACK_SITUATIONS: Situation[] = [
  { id: 'wasted-day', label: 'I wasted the whole day', actions: [phone, desk, fiveMin], tone: { direct: 'Feeling guilty won’t give you the time back. The next five minutes still count.', supportive: 'It happens to everyone. The day isn’t over yet.', calm: 'Let today go. One small action now.' } },
  { id: 'broke-routine', label: 'I broke my routine', actions: [tomorrow, fiveMin], tone: { direct: 'You missed a day. That doesn’t mean you lose another one.', supportive: 'Routines bend. Let’s get you back on track gently.', calm: 'Start with just the first step.' } },
  { id: 'skipped-workout', label: 'I skipped my workout', actions: [mobility, pushups, walk], tone: { direct: 'Don’t make up for it with punishment. Move a little now and schedule the next one.', supportive: 'Missing one workout changes nothing long-term. Let’s move a bit.', calm: 'Gentle movement is enough today.' } },
  { id: 'procrastinated', label: 'I procrastinated', actions: [fiveMin, desk], tone: { direct: 'You already know what to do. Stop negotiating with yourself. Five minutes.', supportive: 'Starting is the hardest part. Make it tiny.', calm: 'Open the task. That’s all.' } },
  { id: 'failed-goal', label: 'I missed my goal', actions: [write, tomorrow], tone: { direct: 'Missing a goal is feedback. Adjust it, then act on it.', supportive: 'Goals are guesses. Let’s make the next one realistic.', calm: 'Look at what happened without judging.' } },
  { id: 'scrolling', label: 'Too much scrolling', actions: [phone, walk], tone: { direct: 'Put the phone in another room. Willpower loses to distance.', supportive: 'Apps are designed to be hard to put down. It’s not just you.', calm: 'Screen off. Look up. Breathe.' } },
  { id: 'disappointed', label: 'I disappointed myself', actions: [write, fiveMin], tone: { direct: 'Your past mistakes are not your identity. Choose differently next.', supportive: 'You care, which is why it hurts. That care is a strength.', calm: 'Be kind to yourself, then take one step.' } },
  { id: 'behind', label: 'I feel behind everyone', actions: [write, fiveMin], tone: { direct: 'Stop comparing your chapter one to someone else’s chapter twenty.', supportive: 'Everyone shows their highlights. You are on your own path.', calm: 'Your only race is with yesterday’s you.' } },
  { id: 'where-start', label: 'I don’t know where to start', actions: [write, desk], tone: { direct: 'Write down one thing. That’s where you start.', supportive: 'Let’s find one small, clear step together.', calm: 'Pick the smallest possible start.' } },
];

export const QUOTES = [
  'Discipline begins when excuses end.',
  'One bad day does not deserve a second.',
  'You don’t need to fix your whole life today. Fix the next decision.',
  'Small actions. Repeated consistently. Extraordinary results.',
  'You cannot control yesterday. You can control your next move.',
  'A comeback doesn’t need an audience. It needs action.',
  'Rest if you need to. Just don’t quit on yourself today.',
  'You are not behind. You are responsible for your next step.',
  'Less guilt. More action.',
  'Your future is built by the ordinary things you repeat.',
  'Don’t promise yourself a new life. Prove it with one small action.',
  'Stop waiting to feel motivated. Build momentum through action.',
];

export const quoteFor = (seed: string) => QUOTES[[...seed].reduce((a, c) => a + c.charCodeAt(0), new Date().getDate()) % QUOTES.length];

/** Shown instead of a challenge when someone signals serious distress. */
export const SUPPORT = {
  title: 'You don’t have to handle this alone.',
  body: 'If you’re thinking about hurting yourself or feel unsafe, please reach out to someone now: a person you trust, your local emergency number, or a crisis line. You can find free, confidential helplines in your country at findahelpline.com.',
};

/** Firm, never humiliating. Shown in reports when something was missed. */
export const MISSED_MESSAGES = [
  'You made the commitment. Now take responsibility for the result.',
  'Excuses don’t complete goals. Actions do.',
  'You can’t change the missed task. You can still change what happens next.',
  'Discipline is doing what matters even when motivation disappears.',
  'Don’t let one missed task become a missed week.',
  'You wanted change. This is where you prove it to yourself.',
];

/** Shown after a completed mission. */
export const PRAISE = [
  'Mission complete. You said you would, and you did.',
  'Another promise kept.',
  'You’re building momentum.',
  'That’s discipline.',
];

/**
 * Short, well-documented quotes with their source. Only quotes we can attribute with
 * confidence are included; everything else in the app is original writing.
 */
export const VOICES = [
  { text: 'Discipline equals freedom.', who: 'Jocko Willink', source: 'Title of his 2017 book' },
  { text: 'Be water, my friend.', who: 'Bruce Lee', source: 'Longstreet (TV, 1971)' },
  { text: 'Who’s gonna carry the boats?', who: 'David Goggins', source: 'Can’t Hurt Me (2018)' },
  { text: 'The last three or four reps is what makes the muscle grow.', who: 'Arnold Schwarzenegger', source: 'Pumping Iron (1977)' },
];

import type { Mood } from '@/components/companion';
import type { Tone } from '@/store/app';

// What the falcon says. Lines rotate by day and moment so they don't repeat back to back,
// and the coach tone the user picked changes the voice.

type Moment = 'start' | 'progress' | 'done' | 'complete' | 'comeback' | 'rest' | 'levelup' | 'lesson';

const LINES: Record<Moment, Record<Tone, string[]>> = {
  start: {
    direct: ['First mission. Go.', 'Small step, right now.', 'Today counts. Start.'],
    supportive: ['Let’s get this done together!', 'Ready for your first mission?', 'Your future self is cheering already.'],
    calm: ['One small thing to begin.', 'No rush. Just the first step.', 'Breathe, then begin.'],
  },
  progress: {
    direct: ['Good. Next one.', 'Keep moving.', 'Halfway isn’t done.'],
    supportive: ['Another one down — you’re on a roll!', 'You’re getting stronger!', 'Look at you go!'],
    calm: ['Nice and steady.', 'One more, gently.', 'You’re doing well.'],
  },
  done: {
    direct: ['Mission complete. Earned.', 'Done. That’s discipline.', 'Logged. Next.'],
    supportive: ['Another mission completed!', 'Your future self is going to appreciate this.', 'That was real progress!'],
    calm: ['Well done. Take a breath.', 'Quietly, you’re changing.', 'That’s one more brick laid.'],
  },
  complete: {
    direct: ['All missions done. Rest — you earned it.', 'Day won.'],
    supportive: ['Journey complete for today! I’m proud of you.', 'You did everything you said you would!'],
    calm: ['Today is complete. Rest well.', 'A full day. Be proud.'],
  },
  comeback: {
    direct: ['Back. That’s what matters. Start small.', 'Missed days happen. Today doesn’t.'],
    supportive: ['Welcome back! Your progress is still here.', 'So glad you’re back — let’s ease in.'],
    calm: ['Welcome back. One small mission today.', 'No guilt. Just a gentle restart.'],
  },
  rest: {
    direct: ['Rest day. Recover properly.', 'No missions today. Sleep well.'],
    supportive: ['Rest day! Recovery is part of the game.', 'Take it easy — you’ve earned it.'],
    calm: ['A quiet day. Let your body recover.', 'Rest is training too.'],
  },
  levelup: {
    direct: ['New level. Keep climbing.', 'Level up. Earned, not given.'],
    supportive: ['LEVEL UP! Look how far you’ve come!', 'You’re evolving!'],
    calm: ['A new level, reached step by step.', 'Steady work, new level.'],
  },
  lesson: {
    direct: ['Quick lesson. Then do it.', 'Thirty seconds of why.'],
    supportive: ['Here’s a quick tip before you start!', 'Learn it, then crush it!'],
    calm: ['A short idea to take with you.', 'Read this slowly, then begin.'],
  },
};

const MOODS: Record<Moment, Mood> = { start: 'happy', progress: 'cheer', done: 'proud', complete: 'proud', comeback: 'calm', rest: 'sleepy', levelup: 'cheer', lesson: 'happy' };

/** A line for this moment, different from yesterday's and from the last one shown. */
export function falconSays(moment: Moment, tone: Tone, seed = 0): { line: string; mood: Mood } {
  const pool = LINES[moment][tone];
  const day = Math.floor(Date.now() / 86_400_000);
  return { line: pool[(day + seed) % pool.length], mood: MOODS[moment] };
}

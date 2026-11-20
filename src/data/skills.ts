// Calisthenics skill progressions. A step is "passed" when the target is hit with clean form
// in two sessions. Advanced skills stay locked until their prerequisites are met.

export type Step = { name: string; target: string; cues: string[]; mistakes: string[] };
export type Skill = { id: string; name: string; muscles: string; level: 'basic' | 'intermediate' | 'advanced'; requires?: { skill: string; step: number }[]; steps: Step[] };

const s = (name: string, target: string, cues: string[], mistakes: string[]): Step => ({ name, target, cues, mistakes });

export const SKILLS: Skill[] = [
  { id: 'push', name: 'Push-up', muscles: 'Chest, shoulders, triceps', level: 'basic', steps: [
    s('Wall push-up', '3 × 15', ['Body straight', 'Chest to the wall'], ['Hips sagging']),
    s('Incline push-up', '3 × 12', ['Hands on a bench', 'Elbows ~45° from the body'], ['Flaring elbows wide']),
    s('Knee push-up', '3 × 12', ['Straight line from knees to head'], ['Bending at the hips']),
    s('Push-up', '3 × 10', ['Full range, chest near floor', 'Brace core and glutes'], ['Half reps', 'Head dropping']),
    s('Decline push-up', '3 × 10', ['Feet on a bench'], ['Lower back arching']),
    s('Archer push-up', '3 × 6 / side', ['Shift weight to one arm'], ['Rushing the movement']),
  ] },
  { id: 'pull', name: 'Pull-up', muscles: 'Back, biceps', level: 'basic', steps: [
    s('Dead hang', '3 × 30 s', ['Shoulders active, not shrugged'], ['Swinging']),
    s('Inverted row', '3 × 10', ['Body straight under a table or bar'], ['Hips dropping']),
    s('Negative pull-up', '3 × 5 (5 s down)', ['Jump up, lower slowly'], ['Dropping fast']),
    s('Band-assisted pull-up', '3 × 8', ['Full hang to chin over bar'], ['Kipping']),
    s('Pull-up', '3 × 6', ['Chest toward bar', 'Control the descent'], ['Half reps']),
    s('Chest-to-bar pull-up', '3 × 5', ['Pull higher, lean back slightly'], ['Losing tension at the bottom']),
  ] },
  { id: 'squat', name: 'Squat', muscles: 'Legs, glutes', level: 'basic', steps: [
    s('Box squat', '3 × 15', ['Sit to a chair and stand'], ['Knees collapsing in']),
    s('Bodyweight squat', '3 × 20', ['Hips to knee height or lower'], ['Heels lifting']),
    s('Split squat', '3 × 10 / leg', ['Vertical front shin'], ['Leaning forward too far']),
    s('Bulgarian split squat', '3 × 10 / leg', ['Back foot on a bench'], ['Bouncing']),
    s('Assisted pistol squat', '3 × 6 / leg', ['Hold a door frame'], ['Knee caving']),
    s('Pistol squat', '3 × 5 / leg', ['Arms forward to balance'], ['Rounding the back hard']),
  ] },
  { id: 'dip', name: 'Dip', muscles: 'Chest, triceps', level: 'basic', steps: [
    s('Bench dip (knees bent)', '3 × 12', ['Shoulders down'], ['Going too deep']),
    s('Bench dip (legs straight)', '3 × 12', ['Elbows point back'], ['Shrugging']),
    s('Negative dip', '3 × 5 (4 s down)', ['Lower slowly to ~90°'], ['Dropping']),
    s('Parallel bar dip', '3 × 8', ['Slight forward lean'], ['Shoulder pain: stop']),
  ] },
  { id: 'core', name: 'Core', muscles: 'Abs, lower back', level: 'basic', steps: [
    s('Plank', '3 × 30 s', ['Squeeze glutes'], ['Hips too high']),
    s('Hollow body hold', '3 × 20 s', ['Lower back pressed down'], ['Arching']),
    s('Hanging knee raise', '3 × 10', ['No swinging'], ['Using momentum']),
    s('Hanging leg raise', '3 × 8', ['Legs straight, slow'], ['Swinging']),
    s('L-sit (tuck)', '3 × 10 s', ['Push down through hands'], ['Shoulders shrugging']),
  ] },
  { id: 'handstand', name: 'Handstand', muscles: 'Shoulders, core', level: 'intermediate', requires: [{ skill: 'push', step: 3 }, { skill: 'core', step: 1 }], steps: [
    s('Pike hold', '3 × 20 s', ['Hips over shoulders'], ['Bent arms']),
    s('Wall walk', '3 × 3', ['Walk feet up the wall slowly'], ['Arching the back']),
    s('Chest-to-wall handstand', '3 × 30 s', ['Stack wrists, shoulders, hips'], ['Banana back']),
    s('Freestanding kick-up', '10 attempts', ['Small kick, fingertips balance'], ['Kicking too hard']),
    s('Freestanding handstand', '3 × 15 s', ['Push tall through shoulders'], ['Looking too far forward']),
  ] },
  { id: 'muscleup', name: 'Muscle-up', muscles: 'Back, chest, arms', level: 'advanced', requires: [{ skill: 'pull', step: 5 }, { skill: 'dip', step: 3 }], steps: [
    s('Explosive pull-up', '3 × 5', ['Pull to lower chest'], ['Slow pulls']),
    s('Straight bar dip', '3 × 8', ['Lean over the bar'], ['Elbows flaring']),
    s('Jumping muscle-up', '3 × 3', ['Practise the transition'], ['Chicken-winging']),
    s('Muscle-up', '3 × 1–3', ['Pull high, lean over, press'], ['Kipping wildly']),
  ] },
  { id: 'frontlever', name: 'Front lever', muscles: 'Back, core', level: 'advanced', requires: [{ skill: 'pull', step: 4 }, { skill: 'core', step: 3 }], steps: [
    s('Tuck front lever', '3 × 10 s', ['Arms straight, knees tucked'], ['Bent arms']),
    s('Advanced tuck', '3 × 10 s', ['Flat back'], ['Rounded back']),
    s('One-leg front lever', '3 × 8 s', ['Hips level'], ['Hips dropping']),
    s('Front lever', '3 × 5 s', ['Body horizontal, lats engaged'], ['Pike at the hips']),
  ] },
  { id: 'backlever', name: 'Back lever', muscles: 'Shoulders, back', level: 'advanced', requires: [{ skill: 'pull', step: 4 }, { skill: 'core', step: 2 }], steps: [
    s('German hang', '3 × 15 s', ['Go slowly; shoulder stretch'], ['Forcing range']),
    s('Tuck back lever', '3 × 10 s', ['Straight arms'], ['Bent arms']),
    s('Straddle back lever', '3 × 8 s', ['Legs wide'], ['Hips sagging']),
    s('Back lever', '3 × 5 s', ['Body flat'], ['Arching']),
  ] },
  { id: 'planche', name: 'Planche', muscles: 'Shoulders, core', level: 'advanced', requires: [{ skill: 'push', step: 5 }, { skill: 'handstand', step: 2 }], steps: [
    s('Planche lean', '3 × 20 s', ['Shoulders ahead of hands'], ['Bent elbows']),
    s('Frog stand', '3 × 20 s', ['Knees on elbows'], ['Wrists unprepared: warm up']),
    s('Tuck planche', '3 × 8 s', ['Round upper back'], ['Hips too low']),
    s('Advanced tuck planche', '3 × 6 s', ['Flat back'], ['Rushing progress']),
  ] },
];

export function skillUnlocked(skill: Skill, progress: Record<string, number>): boolean {
  return (skill.requires ?? []).every((r) => (progress[r.skill] ?? 0) >= r.step);
}

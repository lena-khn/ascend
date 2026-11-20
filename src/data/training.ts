// Exercise library and programs. Volumes follow common beginner/intermediate guidance
// (roughly 10–20 hard sets per muscle per week, 1–3 reps in reserve) and always include
// rest days. Nothing here is medical advice.

export type Equipment = 'none' | 'dumbbells' | 'barbell' | 'machines' | 'bar' | 'bands';

export type Exercise = { id: string; name: string; muscles: string; equipment: Equipment[]; cues: string[]; easier?: string };

export const EXERCISES: Exercise[] = [
  { id: 'pushup', name: 'Push-up', muscles: 'Chest, shoulders, triceps', equipment: ['none'], cues: ['Hands under shoulders', 'Body in one straight line', 'Lower until chest is a fist from the floor'], easier: 'Incline push-up on a bench or wall' },
  { id: 'squat-bw', name: 'Bodyweight squat', muscles: 'Quads, glutes', equipment: ['none'], cues: ['Feet shoulder-width', 'Sit back and down', 'Knees track over toes'] },
  { id: 'lunge', name: 'Reverse lunge', muscles: 'Quads, glutes', equipment: ['none', 'dumbbells'], cues: ['Step back, drop the back knee', 'Front shin stays upright', 'Push through the front heel'] },
  { id: 'glute-bridge', name: 'Glute bridge', muscles: 'Glutes, hamstrings', equipment: ['none'], cues: ['Feet flat, knees bent', 'Squeeze glutes to lift hips', 'Pause 1 second at the top'] },
  { id: 'plank', name: 'Plank', muscles: 'Core', equipment: ['none'], cues: ['Elbows under shoulders', 'Squeeze glutes and brace', 'Breathe steadily'] },
  { id: 'row-db', name: 'Dumbbell row', muscles: 'Back, biceps', equipment: ['dumbbells'], cues: ['Flat back, hand on bench', 'Pull elbow to hip', 'Lower with control'] },
  { id: 'press-db', name: 'Dumbbell bench press', muscles: 'Chest, triceps', equipment: ['dumbbells'], cues: ['Shoulder blades pinched', 'Lower to chest level', 'Press up and slightly in'] },
  { id: 'ohp-db', name: 'Dumbbell shoulder press', muscles: 'Shoulders, triceps', equipment: ['dumbbells'], cues: ['Brace core', 'Press straight overhead', 'Do not arch the lower back'] },
  { id: 'rdl', name: 'Romanian deadlift', muscles: 'Hamstrings, glutes', equipment: ['dumbbells', 'barbell'], cues: ['Soft knees', 'Push hips back, flat back', 'Stop when hamstrings stretch'] },
  { id: 'goblet', name: 'Goblet squat', muscles: 'Quads, glutes', equipment: ['dumbbells'], cues: ['Hold weight at chest', 'Elbows inside knees at the bottom', 'Stand tall'] },
  { id: 'squat-bb', name: 'Barbell back squat', muscles: 'Quads, glutes', equipment: ['barbell'], cues: ['Bar on upper back', 'Brace before each rep', 'Hips to at least knee height'] },
  { id: 'bench-bb', name: 'Barbell bench press', muscles: 'Chest, triceps', equipment: ['barbell'], cues: ['Feet planted, slight arch', 'Touch lower chest', 'Use a spotter or safety pins'] },
  { id: 'deadlift', name: 'Deadlift', muscles: 'Back, glutes, hamstrings', equipment: ['barbell'], cues: ['Bar over mid-foot', 'Flat back, chest up', 'Push the floor away'] },
  { id: 'ohp-bb', name: 'Overhead press', muscles: 'Shoulders', equipment: ['barbell'], cues: ['Squeeze glutes', 'Bar path close to face', 'Lock out overhead'] },
  { id: 'row-bb', name: 'Barbell row', muscles: 'Back', equipment: ['barbell'], cues: ['Hinge to ~45°', 'Pull to lower ribs', 'No jerking'] },
  { id: 'pulldown', name: 'Lat pulldown', muscles: 'Back, biceps', equipment: ['machines'], cues: ['Chest up', 'Pull bar to upper chest', 'Control the way up'] },
  { id: 'legpress', name: 'Leg press', muscles: 'Quads, glutes', equipment: ['machines'], cues: ['Lower back stays on the pad', 'Knees track over toes', 'Do not lock knees hard'] },
  { id: 'pullup', name: 'Pull-up', muscles: 'Back, biceps', equipment: ['bar'], cues: ['Full hang to start', 'Pull chest toward bar', 'Lower slowly'], easier: 'Band-assisted or negative pull-ups' },
  { id: 'dip', name: 'Dip', muscles: 'Chest, triceps', equipment: ['bar'], cues: ['Shoulders down', 'Lower to ~90° elbows', 'Stop if shoulders hurt'], easier: 'Bench dips with bent knees' },
  { id: 'hang-raise', name: 'Hanging knee raise', muscles: 'Core', equipment: ['bar'], cues: ['No swinging', 'Curl hips up', 'Lower slowly'] },
  { id: 'band-pull', name: 'Band pull-apart', muscles: 'Upper back', equipment: ['bands'], cues: ['Arms straight', 'Squeeze shoulder blades', 'Slow return'] },
  { id: 'jog', name: 'Easy run or brisk walk', muscles: 'Heart, lungs', equipment: ['none'], cues: ['You can still talk in sentences', 'Steady pace', 'Stop if you feel chest pain or dizziness'] },
  { id: 'intervals', name: 'Intervals', muscles: 'Heart, lungs', equipment: ['none'], cues: ['30 s hard, 90 s easy', 'Warm up 5 minutes first', 'Skip if you are sore or unwell'] },
  { id: 'mobility', name: 'Mobility flow', muscles: 'Hips, shoulders, spine', equipment: ['none'], cues: ['Move slowly', 'Never force a stretch', 'Breathe out into each position'] },
];

export type Block = { exercise: string; sets: number; reps: string; rest: number }; // rest in seconds
export type Day = { id: string; name: string; blocks: Block[] };
export type Program = { id: string; name: string; goal: string; level: 'beginner' | 'intermediate' | 'advanced'; place: 'home' | 'gym' | 'both'; days: Day[]; perWeek: number; minutes: number; progression: string; adultOnly?: boolean };

export const PROGRAMS: Program[] = [
  { id: 'start-home', name: 'Foundation (home)', goal: 'Beginner fitness', level: 'beginner', place: 'home', perWeek: 3, minutes: 30, progression: 'Add 1–2 reps each session. When you hit the top of the range on every set, make it harder (slower lowering, or the next variation).',
    days: [{ id: 'a', name: 'Full body A', blocks: [{ exercise: 'squat-bw', sets: 3, reps: '10–15', rest: 60 }, { exercise: 'pushup', sets: 3, reps: '6–12', rest: 75 }, { exercise: 'glute-bridge', sets: 3, reps: '12–15', rest: 60 }, { exercise: 'plank', sets: 3, reps: '20–40 s', rest: 45 }] },
      { id: 'b', name: 'Full body B', blocks: [{ exercise: 'lunge', sets: 3, reps: '8–12 / leg', rest: 60 }, { exercise: 'pushup', sets: 3, reps: '6–12', rest: 75 }, { exercise: 'jog', sets: 1, reps: '15 min', rest: 0 }, { exercise: 'mobility', sets: 1, reps: '8 min', rest: 0 }] }] },
  { id: 'muscle-db', name: 'Muscle builder (dumbbells)', goal: 'Build muscle', level: 'beginner', place: 'home', perWeek: 3, minutes: 45, progression: 'Use a weight you could lift 1–3 more times. When all sets reach the top of the rep range, go up to the next dumbbell.',
    days: [{ id: 'a', name: 'Full body A', blocks: [{ exercise: 'goblet', sets: 3, reps: '8–12', rest: 90 }, { exercise: 'press-db', sets: 3, reps: '8–12', rest: 90 }, { exercise: 'row-db', sets: 3, reps: '10–12', rest: 75 }, { exercise: 'plank', sets: 2, reps: '30–45 s', rest: 45 }] },
      { id: 'b', name: 'Full body B', blocks: [{ exercise: 'rdl', sets: 3, reps: '8–12', rest: 90 }, { exercise: 'ohp-db', sets: 3, reps: '8–12', rest: 90 }, { exercise: 'lunge', sets: 3, reps: '10 / leg', rest: 75 }, { exercise: 'row-db', sets: 3, reps: '10–12', rest: 75 }] }] },
  { id: 'upper-lower', name: 'Upper / Lower (gym)', goal: 'Build muscle', level: 'intermediate', place: 'gym', perWeek: 4, minutes: 60, progression: 'Double progression: hit the top of the rep range on all sets, then add the smallest weight increase.',
    days: [{ id: 'u', name: 'Upper', blocks: [{ exercise: 'bench-bb', sets: 4, reps: '6–10', rest: 120 }, { exercise: 'row-bb', sets: 4, reps: '8–10', rest: 120 }, { exercise: 'ohp-db', sets: 3, reps: '8–12', rest: 90 }, { exercise: 'pulldown', sets: 3, reps: '10–12', rest: 90 }] },
      { id: 'l', name: 'Lower', blocks: [{ exercise: 'squat-bb', sets: 4, reps: '6–10', rest: 150 }, { exercise: 'rdl', sets: 3, reps: '8–10', rest: 120 }, { exercise: 'legpress', sets: 3, reps: '10–12', rest: 90 }, { exercise: 'plank', sets: 3, reps: '45 s', rest: 45 }] }] },
  { id: 'strength', name: 'Strength basics (barbell)', goal: 'Get stronger', level: 'intermediate', place: 'gym', perWeek: 3, minutes: 60, progression: 'Add 2.5 kg to lower-body lifts and 1–2.5 kg to upper-body lifts when all sets are completed with good form. Use safety pins.',
    days: [{ id: 'a', name: 'Day A', blocks: [{ exercise: 'squat-bb', sets: 3, reps: '5', rest: 180 }, { exercise: 'bench-bb', sets: 3, reps: '5', rest: 180 }, { exercise: 'row-bb', sets: 3, reps: '8', rest: 120 }] },
      { id: 'b', name: 'Day B', blocks: [{ exercise: 'squat-bb', sets: 3, reps: '5', rest: 180 }, { exercise: 'ohp-bb', sets: 3, reps: '5', rest: 180 }, { exercise: 'deadlift', sets: 1, reps: '5', rest: 180 }] }] },
  { id: 'calisthenics', name: 'Calisthenics', goal: 'Strength with bodyweight', level: 'beginner', place: 'home', perWeek: 3, minutes: 40, progression: 'Move to harder variations once you reach 3 sets of the top reps: incline → floor → decline push-ups, assisted → full pull-ups.',
    days: [{ id: 'a', name: 'Pull + legs', blocks: [{ exercise: 'pullup', sets: 4, reps: '3–8', rest: 120 }, { exercise: 'squat-bw', sets: 3, reps: '15–20', rest: 60 }, { exercise: 'hang-raise', sets: 3, reps: '8–12', rest: 60 }] },
      { id: 'b', name: 'Push + core', blocks: [{ exercise: 'dip', sets: 4, reps: '5–10', rest: 120 }, { exercise: 'pushup', sets: 3, reps: '10–20', rest: 75 }, { exercise: 'plank', sets: 3, reps: '45 s', rest: 45 }] }] },
  { id: 'conditioning', name: 'General fitness', goal: 'Get fitter', level: 'beginner', place: 'both', perWeek: 3, minutes: 35, progression: 'Each week add a few minutes of easy cardio or one more interval. Keep most cardio easy.',
    days: [{ id: 'a', name: 'Strength circuit', blocks: [{ exercise: 'goblet', sets: 3, reps: '10', rest: 60 }, { exercise: 'pushup', sets: 3, reps: '8–12', rest: 60 }, { exercise: 'row-db', sets: 3, reps: '10', rest: 60 }] },
      { id: 'b', name: 'Cardio', blocks: [{ exercise: 'jog', sets: 1, reps: '25 min', rest: 0 }, { exercise: 'mobility', sets: 1, reps: '8 min', rest: 0 }] }] },
  { id: 'mobility', name: 'Mobility & recovery', goal: 'Move better', level: 'beginner', place: 'both', perWeek: 3, minutes: 15, progression: 'Hold positions a little longer each week. Never push into pain.',
    days: [{ id: 'a', name: 'Mobility', blocks: [{ exercise: 'mobility', sets: 1, reps: '12 min', rest: 0 }, { exercise: 'glute-bridge', sets: 2, reps: '12', rest: 45 }] }] },
];

/** Pick a program from the fitness assessment. Under-18s never get fat-loss framing or heavy barbell work. */
export function recommendProgram(a: { level: string; place: string; equipment: Equipment[]; goal: string; minor: boolean }): Program {
  if (a.minor) return a.equipment.includes('bar') ? PROGRAMS.find((p) => p.id === 'calisthenics')! : PROGRAMS[0];
  if (a.place === 'gym' && a.level !== 'beginner') return PROGRAMS.find((p) => p.id === (a.goal === 'athletic' ? 'strength' : 'upper-lower'))!;
  if (a.goal === 'fitness') return PROGRAMS.find((p) => p.id === 'conditioning')!;
  if (a.equipment.includes('dumbbells') || a.place === 'gym') return PROGRAMS.find((p) => p.id === 'muscle-db')!;
  if (a.equipment.includes('bar')) return PROGRAMS.find((p) => p.id === 'calisthenics')!;
  return PROGRAMS[0];
}

export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id)!;

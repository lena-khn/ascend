// ASCEND character clips. Every reaction is ADDITIVE on top of the idle layer and starts and ends at
// zero, so a clip eases in from whatever idle is doing and hands back to it without a jump.
// Times are seconds. Rotation is degrees (positive = clockwise on screen), x/y are source pixels,
// sx/sy are scale deltas (0.01 = +1 %).
//
// Bone names follow the shared ASCEND humanoid rig (root, legs, torso, head, cape, pauldron,
// arm_{r,l}_{upper,lower}); "r" is the character's own right (left of screen).

import type { Channel } from './rig';

/** Easing of the segment that ENDS at a key. */
export const E = { lin: 0, io: 1, out: 2, in: 3, back: 4 } as const;
type Key = [t: number, v: number, ease?: number];
type Tracks = Record<string, Partial<Record<Channel, Key[]>>>;

/** Faces and hands: each event sets the state from its time on. */
export const EYES = { open: 0, closed: 1 } as const;
/** rest = the art's own calm, serious mouth; smile = closed, corners lifted; open = a confident parted smile. */
export const MOUTH = { rest: 0, open: 1, smile: 2 } as const;
export const HAND = { open: 0, fist: 1 } as const;
type Face = [t: number, eyes: number, mouth: number, hand: number];

/** Effect curves (0–1) for the level-up layer. */
type Fx = { aura?: Key[]; ring?: Key[]; column?: Key[]; motes?: Key[] };

export type ClipDef = { dur: number; tracks: Tracks; faces?: Face[]; fx?: Fx };

export const CLIP_NAMES = [
  'character_welcome',
  'character_habit_complete',
  'character_mission_complete',
  'character_victory',
  'character_achievement',
  'character_comeback',
  'character_focus',
  'character_level_up',
] as const;
export type ClipName = (typeof CLIP_NAMES)[number] | 'character_idle';

const { io, out, back } = E;
const O = EYES.open, C = EYES.closed;
const R = MOUTH.rest, OP = MOUTH.open, SM = MOUTH.smile;
const OH = HAND.open, F = HAND.fist;

/** The fist pump, reused by victory and level-up. `t0` = start, `hold` = seconds held at the top. */
function pump(t0: number, hold: number): Tracks {
  const a = t0, top = t0 + 0.34, end = top + hold, back_ = end + 0.6;
  return {
    torso: {
      y: [[a, 0], [a + 0.18, 5, io], [top, -7, out], [end, -4, io], [back_, 0, io]],
      sy: [[a, 0], [a + 0.18, -0.008, io], [top, 0.012, out], [back_, 0, io]],
    },
    arm_r_upper: { rot: [[a, 0], [a + 0.18, -3, io], [top, 11, out], [top + 0.4, 8, io], [top + 0.7, 11, io], [end, 10, io], [back_, 0, io]] },
    arm_r_lower: { rot: [[a, 0], [a + 0.18, -6, io], [top, 165, out], [top + 0.18, 157, io], [top + 0.4, 151, io], [top + 0.7, 160, io], [end, 158, io], [back_, 0, io]] },
    arm_l_upper: { rot: [[a, 0], [top, -3, out], [back_, 0, io]] },
    arm_l_lower: { rot: [[a, 0], [top + 0.05, -7, out], [back_, 0, io]] },
    head: {
      rot: [[a, 0], [a + 0.18, 2, io], [top, -3, out], [end, -2.5, io], [back_, 0, io]],
      y: [[a, 0], [top, -2, out], [back_, 0, io]],
    },
    // the cape lags the body: overshoots one way, then settles
    cape: { rot: [[a, 0], [a + 0.3, 0.7, io], [top + 0.35, -1.6, io], [top + 0.9, 0.6, io], [top + 1.5, -0.3, io], [back_ + 0.25, 0, io]] },
  };
}

/** Join phases in time order: keys of the same bone/channel are appended (later phases start where earlier ones end). */
function merge(...ts: Tracks[]): Tracks {
  const out_: Tracks = {};
  for (const t of ts) {
    for (const [bone, chs] of Object.entries(t)) {
      const b = (out_[bone] ??= {});
      for (const [ch, keys] of Object.entries(chs) as [Channel, Key[]][]) b[ch] = [...(b[ch] ?? []), ...keys];
    }
  }
  return out_;
}

/** A wave with the right hand (welcome, comeback). */
function wave(gentle: boolean): ClipDef {
  const amp = gentle ? 9 : 13;
  return {
    dur: 2.7,
    tracks: {
      arm_r_upper: { rot: [[0, 0], [0.45, 12, out], [2.15, 12, io], [2.7, 0, io]] },
      arm_r_lower: { rot: [[0, 0], [0.45, 150, out], [0.72, 150 - amp, io], [0.99, 150, io], [1.26, 150 - amp, io], [1.53, 149, io], [2.15, 147, io], [2.7, 0, io]] },
      head: { rot: [[0, 0], [0.4, -3.5, io], [2.15, -3, io], [2.7, 0, io]], y: [[0, 0], [0.4, -1.5, io], [2.7, 0, io]] },
      torso: { y: [[0, 0], [0.4, -2, io], [2.7, 0, io]] },
      cape: { rot: [[0, 0], [0.5, -0.6, io], [1.2, 0.4, io], [2.0, -0.2, io], [2.9, 0, io]] },
    },
    faces: gentle ? [[0, O, R, OH], [0.35, O, SM, OH], [2.3, O, R, OH]] : [[0, O, R, OH], [0.35, O, SM, OH], [1.9, O, R, OH]],
  };
}

export const CLIPS: Record<Exclude<ClipName, 'character_idle'>, ClipDef> = {
  // Looks to you and waves, then back to idle.
  character_welcome: wave(false),

  // Small, quick, warm: a nod and a smile. Plays on every completed habit, so it must never tire.
  character_habit_complete: {
    dur: 1.5,
    tracks: {
      head: { y: [[0, 0], [0.2, 3, io], [0.5, -1.5, out], [1.5, 0, io]], rot: [[0, 0], [0.5, -1.8, out], [1.5, 0, io]] },
      torso: { y: [[0, 0], [0.2, 2.5, io], [0.5, -3, out], [1.5, 0, io]], sy: [[0, 0], [0.5, 0.008, out], [1.5, 0, io]] },
      arm_r_lower: { rot: [[0, 0], [0.5, 10, out], [1.5, 0, io]] },
      arm_l_lower: { rot: [[0, 0], [0.5, -6, out], [1.5, 0, io]] },
      cape: { rot: [[0, 0], [0.4, 0.5, io], [0.9, -0.35, io], [1.7, 0, io]] },
    },
    faces: [[0, O, R, OH], [0.26, O, SM, OH], [1.2, O, R, OH]],
  },

  // All of today's missions: not a cheer but a grounded "done". He draws himself up, chin lifts, the
  // arms tense at his sides, holds it, then lets the breath and the tension go with a small smile.
  character_mission_complete: {
    dur: 2.9,
    tracks: {
      torso: {
        y: [[0, 0], [0.2, 1.5, io], [0.7, -4.5, out], [1.6, -3.5, io], [2.9, 0, io]],
        sy: [[0, 0], [0.7, 0.013, out], [1.6, 0.01, io], [2.9, 0, io]],
      },
      head: { rot: [[0, 0], [0.7, -1.6, out], [1.6, -1.2, io], [2.1, 1.2, io], [2.9, 0, io]], y: [[0, 0], [0.7, -1.5, out], [2.1, 1.5, io], [2.9, 0, io]] },
      arm_r_upper: { rot: [[0, 0], [0.6, 1.2, out], [1.6, 1, io], [2.9, 0, io]] },
      arm_r_lower: { rot: [[0, 0], [0.6, 3.5, out], [1.6, 3, io], [2.9, 0, io]] },
      arm_l_upper: { rot: [[0, 0], [0.6, -1.2, out], [1.6, -1, io], [2.9, 0, io]] },
      arm_l_lower: { rot: [[0, 0], [0.6, -3.5, out], [1.6, -3, io], [2.9, 0, io]] },
      cape: { rot: [[0, 0], [0.5, 0.4, io], [1.1, -0.8, io], [1.9, 0.3, io], [2.9, 0, io]] },
    },
    faces: [[0, O, R, OH], [1.7, O, SM, OH], [1.95, C, SM, OH], [2.07, O, SM, OH], [2.6, O, R, OH]],
  },
  character_victory: { dur: 2.8, tracks: pump(0, 1.1), faces: [[0, O, R, OH], [0.25, O, R, F], [0.4, O, OP, F], [1.6, O, SM, F], [1.74, O, SM, OH], [2.15, O, R, OH]] },
  character_achievement: { dur: 2.6, tracks: pump(0.1, 0.8), faces: [[0, O, R, OH], [0.35, O, R, F], [0.5, O, OP, F], [1.4, O, SM, F], [1.55, O, SM, OH], [1.9, O, R, OH]] },

  // Welcoming, encouraging, never disappointed.
  character_comeback: wave(true),

  // Determined: settles his stance, eyes set, a breath in.
  character_focus: {
    dur: 2.2,
    tracks: {
      torso: { y: [[0, 0], [0.5, -3, io], [1.7, -2, io], [2.2, 0, io]], sy: [[0, 0], [0.5, 0.01, io], [2.2, 0, io]] },
      head: { y: [[0, 0], [0.5, 2, io], [2.2, 0, io]], rot: [[0, 0], [0.5, 1, io], [2.2, 0, io]] },
      arm_r_lower: { rot: [[0, 0], [0.5, 7, io], [2.2, 0, io]] },
      arm_l_lower: { rot: [[0, 0], [0.5, -7, io], [2.2, 0, io]] },
    },
    faces: [[0, O, R, OH], [0.22, C, R, OH], [0.36, O, R, OH]], // a settling blink; hands stay open at his sides
  },

  // Gather (eyes closed, weight down) → rise in light → fist pump → settle.
  character_level_up: {
    dur: 4.8,
    tracks: merge(
      {
        torso: {
          y: [[0, 0], [0.7, 6, io], [1.35, -10, out], [1.55, -9, io], [1.73, -9, io]],
          sy: [[0, 0], [0.7, -0.012, io], [1.35, 0.016, out], [1.73, 0.012, io]],
        },
        head: { y: [[0, 0], [0.7, 5, io], [1.35, -3, out], [1.73, -2, io]], rot: [[0, 0], [0.7, 1.5, io], [1.35, -1, out], [1.73, 0, io]] },
        arm_r_upper: { rot: [[0, 0], [0.7, -2, io], [1.35, 7, out], [1.73, 0, io]] },
        arm_l_upper: { rot: [[0, 0], [0.7, 2, io], [1.35, -7, out], [1.73, 0, io]] },
        arm_r_lower: { rot: [[0, 0], [0.7, -4, io], [1.35, 12, out], [1.73, 0, io]] },
        arm_l_lower: { rot: [[0, 0], [0.7, 4, io], [1.35, -12, out], [1.73, 0, io]] },
        cape: { rot: [[0, 0], [0.7, 0.8, io], [1.35, -2.8, out], [1.73, -1.5, io]] },
      },
      // the pump keeps the torso/head offsets it starts from at 0, so begin it where the rise ends
      offsetPump(pump(1.73, 1.25), { torso: { y: -9, sy: 0.012 }, head: { y: -2 }, cape: { rot: -1.5 } }),
    ),
    faces: [[0, O, R, OH], [0.22, C, R, OH], [1.05, O, R, OH], [1.98, O, R, F], [2.12, O, OP, F], [3.35, O, SM, F], [3.6, O, SM, OH], [3.9, O, R, OH]],
    fx: {
      aura: [[0, 0], [0.7, 0.35, io], [1.35, 1, out], [2.6, 0.75, io], [3.8, 0.3, io], [4.8, 0, io]],
      column: [[0, 0], [1.05, 0, io], [1.35, 1, out], [2.3, 0, io]],
      ring: [[0, 0], [1.25, 0, io], [2.35, 1, out]],
      motes: [[0, 0], [1.2, 0, io], [1.6, 1, out], [3.4, 1, io], [4.4, 0, io]],
    },
  },
};

/** Shift a pump so its first keys start from a held pose instead of zero, and ease back to zero. */
function offsetPump(t: Tracks, from: Record<string, Partial<Record<Channel, number>>>): Tracks {
  const out_: Tracks = {};
  for (const [bone, chs] of Object.entries(t)) {
    out_[bone] = {};
    for (const [ch, keys] of Object.entries(chs) as [Channel, Key[]][]) {
      const base = from[bone]?.[ch] ?? 0;
      if (!base) { out_[bone]![ch] = keys; continue; }
      const last = keys.length - 1;
      // blend the base offset out over the clip: full at the start, zero at the last key
      out_[bone]![ch] = keys.map(([kt, v, e], i) => [kt, v + base * (1 - i / last), e] as Key);
    }
  }
  return out_;
}

// ---- Idle fidgets ---------------------------------------------------------------------------
// Small, unscheduled things a person does while standing: glance aside, shift weight, take a deeper
// breath, check a grip, roll a shoulder. The view picks one at random every 5–14 s (never the same
// twice in a row), plays it at a slightly random speed, and fades it out if a reaction starts.
// Like clips, each starts and ends at zero, so it blends in and out of the breathing idle.

export const FIDGETS: Record<string, ClipDef> = {
  // Looks off to one side (a blink as the eyes move, as people do), holds, comes back.
  glance_left: {
    dur: 3.4,
    tracks: {
      head: { rot: [[0, 0], [0.55, -4.2, io], [2.4, -3.6, io], [3.4, 0, io]], x: [[0, 0], [0.55, -3, io], [2.4, -2.5, io], [3.4, 0, io]] },
      torso: { rot: [[0, 0], [0.8, -0.5, io], [2.4, -0.4, io], [3.4, 0, io]] },
    },
    faces: [[0, O, R, OH], [0.08, C, R, OH], [0.2, O, R, OH], [2.45, C, R, OH], [2.56, O, R, OH]],
  },
  glance_right: {
    dur: 2.9,
    tracks: {
      head: { rot: [[0, 0], [0.5, 3.4, io], [1.9, 3.0, io], [2.9, 0, io]], y: [[0, 0], [0.5, 1.2, io], [2.9, 0, io]] },
      torso: { rot: [[0, 0], [0.7, 0.35, io], [2.9, 0, io]] },
    },
    faces: [[0, O, R, OH], [0.06, C, R, OH], [0.17, O, R, OH]],
  },
  // Weight moves onto the other foot: the hips lean, the shoulders and head counter to stay level.
  shift: {
    dur: 4.2,
    tracks: {
      root: { rot: [[0, 0], [1.0, 0.55, io], [2.9, 0.5, io], [4.2, 0, io]], x: [[0, 0], [1.0, 3, io], [4.2, 0, io]] },
      torso: { rot: [[0, 0], [1.1, -0.45, io], [2.9, -0.4, io], [4.2, 0, io]] },
      head: { rot: [[0, 0], [1.2, -0.3, io], [4.2, 0, io]] },
    },
  },
  // A slower, deeper breath, and a long blink as it goes out.
  sigh: {
    dur: 3.3,
    tracks: {
      torso: { sy: [[0, 0], [1.15, 0.011, io], [1.45, 0.011, io], [3.3, 0, io]], y: [[0, 0], [1.15, -2.2, io], [3.3, 0, io]] },
      head: { y: [[0, 0], [1.15, -1, io], [2.0, 1.4, io], [3.3, 0, io]], rot: [[0, 0], [1.2, -0.6, io], [2.2, 0.5, io], [3.3, 0, io]] },
      arm_r_upper: { rot: [[0, 0], [1.15, 1.2, io], [3.3, 0, io]] },
      arm_l_upper: { rot: [[0, 0], [1.15, -1.2, io], [3.3, 0, io]] },
    },
    faces: [[0, O, R, OH], [1.6, C, R, OH], [1.86, O, R, OH]],
  },
  // Flexes the right arm and lets it hang again: a quiet "ready". (The hand stays open: the fist
  // art is drawn for a raised arm and reads as twisted on a hanging one.)
  flex: {
    dur: 2.3,
    tracks: {
      arm_r_lower: { rot: [[0, 0], [0.4, 5, io], [1.5, 4, io], [2.3, 0, io]] },
      arm_r_upper: { rot: [[0, 0], [0.45, 1.2, io], [2.3, 0, io]] },
      head: { rot: [[0, 0], [0.5, 1.2, io], [1.6, 1, io], [2.3, 0, io]], y: [[0, 0], [0.5, 1.5, io], [2.3, 0, io]] },
    },
    faces: [[0, O, R, OH], [0.5, C, R, OH], [0.62, O, R, OH]],
  },
  // The shoulders lift and settle back, loosening up.
  shoulders: {
    dur: 2.4,
    tracks: {
      torso: { sy: [[0, 0], [0.6, 0.008, io], [2.4, 0, io]], y: [[0, 0], [0.6, -1.6, io], [1.3, 0.6, io], [2.4, 0, io]] },
      arm_r_upper: { rot: [[0, 0], [0.6, -1.5, io], [1.3, 0.8, io], [2.4, 0, io]] },
      arm_l_upper: { rot: [[0, 0], [0.6, 1.5, io], [1.3, -0.8, io], [2.4, 0, io]] },
      head: { y: [[0, 0], [0.6, 1.2, io], [2.4, 0, io]] },
    },
  },
};

// ---- Compiled form for the UI thread ------------------------------------------------------
// tracks[clip][bone][channel] = flat [t, v, ease, t, v, ease, …] (empty = no motion)

export type Compiled = {
  names: string[];
  dur: number[];
  tracks: number[][][][];
  faces: number[][]; // flat [t, eyes, mouth, hand, …]
  fx: number[][][]; // [clip][aura, column, ring, motes] flat keys
};

export function compileClips(boneNames: string[]): Compiled {
  return compileSet(CLIPS, boneNames);
}

/** Compile any set of clip definitions (reactions or fidgets) into flat arrays for the UI thread. */
export function compileSet(defs: Record<string, ClipDef>, boneNames: string[]): Compiled {
  const names = Object.keys(defs);
  const chIndex: Record<Channel, number> = { rot: 0, x: 1, y: 2, sx: 3, sy: 4 };
  return {
    names,
    dur: names.map((n) => defs[n].dur),
    tracks: names.map((n) => {
      const c = defs[n];
      return boneNames.map((b) => {
        const per = [[], [], [], [], []] as number[][];
        for (const [ch, keys] of Object.entries(c.tracks[b] ?? {}) as [Channel, Key[]][]) {
          per[chIndex[ch]] = keys.flatMap(([t, v, e]) => [t, v, e ?? io]);
        }
        return per;
      });
    }),
    faces: names.map((n) => (defs[n].faces ?? []).flat()),
    fx: names.map((n) => {
      const f = defs[n].fx ?? {};
      return [f.aura, f.column, f.ring, f.motes].map((k) => (k ?? []).flatMap(([t, v, e]) => [t, v, e ?? io]));
    }),
  };
}

// keep `back` referenced for authors (overshoot easing available to clips)
void back;

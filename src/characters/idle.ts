// character_idle: procedural, so it never visibly loops.
//
// Each term is [channel, amplitude, kind, rate, seed]:
//   channel: 0 rot (deg), 1 x, 2 y (source px), 3 sx, 4 sy (scale delta)
//   kind 0 = breath: the shared breath curve (asymmetric in/out with a rest, pace and depth drifting), 0 → 1
//   kind 1 = drift:  smooth non-periodic noise at `rate` (cycles per second, roughly), -1 → 1
// Amplitudes are small: life, not performance. The cut-out is 1024×1536 px, so 1° at the root moves
// the head about 22 px; at the 440 pt Home height that is under 7 pt.

export const IDLE: Record<string, number[]> = {
  // Weight drifts between the feet: the whole body leans a fraction about the ankles, and slides a touch.
  root: [0, 0.22, 1, 1 / 7.5, 1, 1, 1.6, 1, 1 / 9.5, 2],
  // The chest rises and widens on the in-breath; the shoulders turn very slightly against the hips.
  torso: [4, 0.010, 0, 0, 0, 3, 0.003, 0, 0, 0, 2, -1.2, 0, 0, 0, 0, 0.28, 1, 1 / 8.5, 3],
  // The head drifts on its own: a slow, small look about, and it dips a little as the breath goes out.
  head: [0, 0.9, 1, 1 / 6.2, 4, 1, 1.2, 1, 1 / 7.1, 5, 2, 0.5, 1, 1 / 5.3, 6, 0, -0.35, 0, 0, 0],
  // The cape moves in the air around him (the hanging physics below adds the lag and swing).
  cape: [0, 0.3, 1, 1 / 4.4, 7, 0, -0.2, 0, 0, 0],
  // Arms hang loose; the shoulders open a touch on each in-breath.
  arm_r_upper: [0, 0.45, 1, 1 / 6.8, 8, 0, 0.35, 0, 0, 0],
  arm_r_lower: [0, 0.6, 1, 1 / 5.6, 9],
  arm_l_upper: [0, -0.4, 1, 1 / 7.4, 10, 0, -0.35, 0, 0, 0],
  arm_l_lower: [0, -0.55, 1, 1 / 6.1, 11],
};

/**
 * Secondary motion: bones that do not follow their pose rigidly but through a damped spring, so they
 * lag, swing and settle like real mass. Applied to the rotation channel, on top of everything else.
 *   f     natural frequency (Hz): low = heavy and slow
 *   z     damping ratio: 1 = settles with no swing, 0.3 = a loose, cloth-like swing
 *   hang  how much the bone counter-rotates against its parents' idle lean (gravity keeps hanging things
 *         vertical; the head keeps the eyes level). Uses the IDLE lean only, so posed clips are untouched.
 *   kick  degrees per (px/s) of the torso's vertical speed: a fast rise or drop swings the piece
 */
export const SECONDARY: { bone: string; f: number; z: number; hang: number; kick: number }[] = [
  { bone: 'head', f: 2.4, z: 0.78, hang: -0.4, kick: 0 },
  { bone: 'cape', f: 1.15, z: 0.3, hang: -0.7, kick: 0.012 },
  { bone: 'pauldron', f: 3.6, z: 0.45, hang: 0, kick: 0.004 },
  { bone: 'arm_r_lower', f: 3.0, z: 0.72, hang: -0.45, kick: 0.006 },
  { bone: 'arm_l_lower', f: 3.0, z: 0.72, hang: -0.45, kick: -0.006 },
];

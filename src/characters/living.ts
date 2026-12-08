// Shared "alive" motion for every ASCEND character surface (the rig, the key art, the companion).
//
// Why this exists: a loop built from one repeating timer (withRepeat, or one clock whose rhythms all
// divide it) repeats exactly, and the eye notices within a few cycles. People don't move like that.
// Here, time runs freely and every rhythm comes from smooth noise or breath that varies its own pace,
// so the motion never repeats, yet nothing jumps: every function below is continuous and smooth.
//
// All helpers are worklets: they run on the UI thread, once per frame, with no React renders.

import { NavigationContext } from 'expo-router/react-navigation';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFrameCallback, useReducedMotion, useSharedValue, type FrameInfo } from 'react-native-reanimated';

/** Hash of an integer lattice point → [0, 1). */
export function hash01(n: number, seed: number) {
  'worklet';
  const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Smooth 1-D value noise in [-1, 1]: random heights at whole numbers, joined with a quintic curve
 * (continuous position, velocity and acceleration, so it never twitches). Never periodic.
 */
export function noise(x: number, seed: number) {
  'worklet';
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  const a = hash01(i, seed) * 2 - 1;
  const b = hash01(i + 1, seed) * 2 - 1;
  return a + (b - a) * u;
}

/** Two octaves of noise: a slow drift with a little finer variation on top, still in about [-1, 1]. */
export function drift(t: number, rate: number, seed: number) {
  'worklet';
  return (noise(t * rate, seed) * 0.75 + noise(t * rate * 2.3 + 17.3, seed + 7) * 0.25);
}

/**
 * One breath at phase p ∈ [0, 1): 0 = empty, 1 = full.
 * A real breath is not a sine. The in-breath is active (about 40 %), the out-breath passive and a little
 * longer (about 45 %), then a short rest before the next one (about 15 %). Both halves have zero
 * velocity at their ends, so the chest never "bounces" at the top or bottom.
 */
export function breathShape(p: number) {
  'worklet';
  if (p < 0.4) return 0.5 - 0.5 * Math.cos((Math.PI * p) / 0.4);
  if (p < 0.85) return 0.5 + 0.5 * Math.cos((Math.PI * (p - 0.4)) / 0.45);
  return 0;
}

/**
 * Seconds per breath right now: about 4.6 s at rest, drifting between roughly 4.0 and 5.2 s.
 * Integrate 1 / breathPeriod(t) to get the breath phase, so the pace changes without any jump.
 */
export function breathPeriod(t: number) {
  'worklet';
  return 4.6 + 0.6 * noise(t / 19, 3.1);
}

/** Depth of the current breath, mostly 1 with an occasional deeper one (a quiet sigh) every half-minute or so. */
export function breathDepth(t: number) {
  'worklet';
  const n = noise(t / 13, 9.4);
  return 0.85 + 0.15 * n + 0.35 * Math.max(0, n - 0.55) / 0.45;
}

/**
 * Advance a damped spring one step toward `target` (semi-implicit Euler, sub-stepped for stability).
 * `f` = natural frequency in Hz, `z` = damping ratio (1 = no overshoot, 0.3 = a loose, cloth-like swing).
 * `s` holds [position, velocity] and is updated in place.
 */
export function springStep(s: number[], i: number, target: number, f: number, z: number, dt: number) {
  'worklet';
  const w = 2 * Math.PI * f;
  const n = dt > 0.017 ? Math.ceil(dt / 0.012) : 1;
  const h = dt / n;
  let x = s[i], v = s[i + 1];
  for (let k = 0; k < n; k++) {
    v += (w * w * (target - x) - 2 * z * w * v) * h;
    x += v * h;
  }
  s[i] = x; s[i + 1] = v;
  return x;
}

/**
 * Run a frame callback only while it can be seen: `active` is true, its screen is focused and the app
 * is in the foreground. `allow()` can veto it (e.g. Reduce Motion with nothing playing).
 * Returns `refresh`, to re-check after `allow()` would change its answer.
 */
export function useFramesWhenVisible(cb: (f: FrameInfo) => void, active: boolean, allow: () => boolean = () => true) {
  const frame = useFrameCallback(cb, false);
  const nav = useContext(NavigationContext);
  const vis = useRef({ focused: nav ? nav.isFocused() : true, app: AppState.currentState === 'active' });
  const allowRef = useRef(allow);
  const refresh = useCallback(() => {
    const v = vis.current;
    const want = active && v.focused && v.app && allowRef.current();
    if (frame.isActive !== want) frame.setActive(want);
  }, [active, frame]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { vis.current.app = st === 'active'; refresh(); });
    const offs = nav ? [nav.addListener('focus', () => { vis.current.focused = true; refresh(); }), nav.addListener('blur', () => { vis.current.focused = false; refresh(); })] : [];
    refresh();
    return () => { sub.remove(); offs.forEach((o) => o()); };
  }, [nav, refresh]);
  // re-check after every render: `allow` may answer differently now (Reduce Motion toggled, a clip started)
  useEffect(() => { allowRef.current = allow; refresh(); });
  useEffect(() => () => frame.setActive(false), [frame]);
  return refresh;
}

/**
 * A free-running clock in seconds for idle motion, plus the breath phase integrated from its drifting pace.
 * Paused when hidden or backgrounded; never runs with Reduce Motion (the figure stays at rest).
 * Each mount starts at a different point in time, so two characters on screen never move in step.
 */
export function useLivingClock(active = true) {
  const reduce = useReducedMotion();
  const [start] = useState(() => Math.random() * 600);
  const time = useSharedValue(start);
  const breath = useSharedValue(0); // accumulated breath phase (whole breaths)
  const tick = useCallback((f: FrameInfo) => {
    'worklet';
    const dt = Math.min(f.timeSincePreviousFrame ?? 16, 50) / 1000;
    const t = time.get() + dt;
    time.set(t);
    breath.set(breath.get() + dt / breathPeriod(t));
  }, [time, breath]);
  useFramesWhenVisible(tick, active, () => !reduce);
  return { time, breath, reduce };
}

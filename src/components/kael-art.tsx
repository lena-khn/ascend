import { Image } from 'expo-image';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { breathDepth, breathShape, drift, noise } from '@/characters/living';

/**
 * Motion for Kael's painted key art (assets/welcome), shared by the welcome screen and every in-app
 * portrait so he moves the same way everywhere.
 *
 * Driven by a free-running clock (useLivingClock), so nothing repeats: breathing changes its pace and
 * depth, hair and cape move on smooth noise with each lock lagging the one before it (hair settles
 * after the head, the cape after the hair), and a slow "air" envelope makes all of it a little
 * stronger or calmer over time. A reaction (`kick`, 0 → 1 over its life) makes the hair and cape
 * swing once and settle, as if he had just moved.
 */

export const KAEL_HERO = require('../../assets/welcome/kael-hero.webp');
export const KAEL_GLOW = require('../../assets/welcome/kael-rim-glow.webp');
export const KAEL_SRC_W = 1024;

/**
 * Sway layers, cut by assets/welcome/source/make_motion_layers.py. `box` is the crop in source px,
 * `pivotY` the line the piece hangs from, `tilt` the largest skew (radians) = sway px / hanging length.
 * `rate` ≈ sways per second, `lag` seconds behind the body (heavier pieces lag more), `seed` its own noise.
 * Each layer carries the smooth background around it, so swaying never opens a gap.
 */
export const KAEL_LAYERS = [
  { src: require('../../assets/welcome/kael-hair-top.webp'), box: [250, 60, 690, 300], pivotY: 245, tilt: 2.5 / 140, rate: 0.21, lag: 0.08, seed: 21 },
  { src: require('../../assets/welcome/kael-hair-left.webp'), box: [136, 171, 360, 612], pivotY: 250, tilt: 5 / 310, rate: 0.19, lag: 0.18, seed: 22 },
  { src: require('../../assets/welcome/kael-hair-right.webp'), box: [533, 133, 762, 564], pivotY: 215, tilt: 4 / 345, rate: 0.2, lag: 0.14, seed: 23 },
  { src: require('../../assets/welcome/kael-cape.webp'), box: [780, 650, 1024, 1410], pivotY: 780, tilt: 7 / 520, rate: 0.14, lag: 0.4, seed: 24 },
] as const;

/** 0 exhaled → 1 inhaled, for the shared breath phase and clock. */
export function breathAt(phase: number, t: number) {
  'worklet';
  return breathShape(phase % 1) * breathDepth(t);
}

/** A swing that starts at once, overshoots and settles within about 1.6 s. `u` = seconds since the kick. */
export function settle(u: number) {
  'worklet';
  if (u <= 0 || u > 2.2) return 0;
  return Math.exp(-2.6 * u) * Math.sin(2 * Math.PI * 1.25 * u);
}

/**
 * The figure's transform: breathing rises from the waist (the bottom edge), and the weight drifts a
 * fraction side to side about the feet, below the frame. `kickT` = seconds since a reaction (or < 0).
 */
export function figureTransform(height: number, t: number, phase: number, kickT: number, breathScale = 0.006) {
  'worklet';
  const b = breathAt(phase, t);
  const s = 1 + breathScale * b;
  const lift = kickT >= 0 && kickT < 2.2 ? -height * 0.006 * Math.sin(Math.min(1, kickT / 0.35) * Math.PI * 0.5) * Math.exp(-1.6 * Math.max(0, kickT - 0.35)) : 0;
  return [
    { translateY: (-height * (s - 1)) / 2 + lift },
    { translateX: drift(t, 1 / 8, 31) * height * 0.0015 },
    { scale: s },
  ];
}

/** One painted piece of the art (a lock of hair, the cape) swaying from its root line. */
export function SwayLayer({ layer, k, time, kick, amount }: {
  layer: (typeof KAEL_LAYERS)[number];
  /** Source px → screen px. */
  k: number;
  time: SharedValue<number>;
  /** Clock time of the last reaction (−1000 = none). */
  kick?: SharedValue<number>;
  /** 0–1 multiplier (e.g. the screen's entrance). */
  amount?: SharedValue<number>;
}) {
  const [x0, y0, x1, y1] = layer.box;
  const w = (x1 - x0) * k;
  const h = (y1 - y0) * k;
  // Skew about the pivot line, not the centre.
  const d = (layer.pivotY - (y0 + y1) / 2) * k;
  const st = useAnimatedStyle(() => {
    const t = time.value - layer.lag;
    const air = 0.75 + 0.25 * noise(t / 9, 5);
    const wave = drift(t, layer.rate, layer.seed) * 1.35;
    const kk = kick ? settle(time.value - kick.value - layer.lag) * 1.6 : 0;
    const angle = layer.tilt * (air * wave + kk) * (amount ? amount.value : 1);
    return { transform: [{ translateY: d }, { skewX: `${angle}rad` }, { translateY: -d }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: x0 * k, top: y0 * k, width: w, height: h }, st]}>
      <Image source={layer.src} style={{ width: w, height: h }} contentFit="fill" transition={0} />
    </Animated.View>
  );
}

/** All sway layers for art drawn `width` wide. Render them right after the hero image, inside the figure. */
export function KaelSway({ width, time, kick, amount }: { width: number; time: SharedValue<number>; kick?: SharedValue<number>; amount?: SharedValue<number> }) {
  const k = width / KAEL_SRC_W;
  return <>{KAEL_LAYERS.map((l, i) => <SwayLayer key={i} layer={l} k={k} time={time} kick={kick} amount={amount} />)}</>;
}


import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, Line, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useLivingClock, noise } from '@/characters/living';
import { breathAt, figureTransform, KAEL_GLOW, KAEL_HERO as HERO, KaelSway } from '@/components/kael-art';
import { Txt } from '@/components/ui';
import { fonts } from '@/theme';

/**
 * The welcome screen's living key art: Kael, the ASCEND protagonist, in cold blue light.
 *
 * Idle motion (src/components/kael-art.tsx, shared with every in-app portrait), on a free-running clock
 * so it never repeats:
 * - breathing: the figure rises about 0.6% from the waist; the pace drifts around 4.6 s per breath, with
 *   an asymmetric in/out and a short rest, and an occasional deeper breath
 * - weight: a fraction of a pixel of side-to-side drift, as a standing person never stays exactly still
 * - hair: three painted locks sway on smooth noise from their roots, each lagging the one before it
 * - cape: the free edge drifts slower and lags the most (it is the heaviest)
 * - a slow "air" envelope makes all sway a little stronger or calmer over time
 * - rim light breathes softly; motes of light drift past at two depths
 * Reduce Motion: everything is still and appears without animation.
 * Sources and how the layers were cut: assets/welcome/README.md.
 */

export const KAEL_HERO = HERO;

/** Where things sit in the illustration, as fractions of its size (1024×1536 source). */
export const KAEL = { aspect: 1.5, hairTop: 0.098, chin: 0.355 } as const;

/** ASCEND's single cool accent: the steel blue of Kael's piping and rim light. */
export const STEEL = '#8FB0E8';
const SCENE_TOP = '#090A0D'; // the illustration's own corner colour, so its edges never show

const TAU = Math.PI * 2;

type HeroProps = {
  /** Illustration size and position, worked out by the screen so the face is never covered. */
  width: number;
  height: number;
  top: number;
  left: number;
  /** Becomes 1 once the art is loaded and placed; drives the entrance. */
  shown: SharedValue<number>;
  onLoad: () => void;
};

/** Full-screen backdrop: charcoal into black, a cold glow behind Kael. */
export function WelcomeBackdrop({ glowX, glowY, glowR }: { glowX: number; glowY: number; glowR: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[SCENE_TOP, '#06070A', '#000000']} locations={[0, 0.45, 0.8]} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', left: glowX - glowR, top: glowY - glowR, width: glowR * 2, height: glowR * 2 }}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="kaelGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={STEEL} stopOpacity={0.12} />
              <Stop offset="0.5" stopColor={STEEL} stopOpacity={0.04} />
              <Stop offset="1" stopColor={STEEL} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#kaelGlow)" />
        </Svg>
      </View>
    </View>
  );
}

/** Kael with his idle motion, rim light, the haze in front of him and the motes of light. */
export function WelcomeHero({ width, height, top, left, shown, onLoad }: HeroProps) {
  const { time, breath, reduce } = useLivingClock();

  const figure = useAnimatedStyle(() => {
    const enter = shown.value;
    const tr = figureTransform(height, time.value, breath.value, -1);
    return {
      opacity: enter,
      transform: [...tr, { translateY: (1 - enter) * 12 }, { scale: 1 + (1 - enter) * 0.02 }] as never,
    };
  });
  const rim = useAnimatedStyle(() => ({
    // the rim light swells a touch with each in-breath and drifts slowly on its own
    opacity: shown.value * (0.15 + 0.07 * breathAt(breath.value, time.value) + 0.06 * noise(time.value / 7, 12)),
  }));

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left, top, width, height }}>
      <Animated.View style={[StyleSheet.absoluteFill, figure]}>
        <Image source={KAEL_HERO} style={StyleSheet.absoluteFill} contentFit="cover" priority="high" transition={0} onLoad={onLoad}
          accessibilityLabel="Kael, the ASCEND hero, standing in cold blue light" />
        {!reduce && <KaelSway width={width} time={time} amount={shown} />}
        <Animated.View style={[StyleSheet.absoluteFill, rim]}>
          <Image source={KAEL_GLOW} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />
        </Animated.View>
        <Callout width={width} height={height} shown={shown} t={time} />
      </Animated.View>
      {/* Soften the side and top edges into the scene (matters where the art is narrower than the screen). */}
      <LinearGradient colors={[SCENE_TOP, 'rgba(9,10,13,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.edge, { left: 0, width: width * 0.12 }]} />
      <LinearGradient colors={['rgba(9,10,13,0)', SCENE_TOP]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.edge, { right: 0, width: width * 0.12 }]} />
      <LinearGradient colors={[SCENE_TOP, 'rgba(9,10,13,0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: height * 0.08 }} />
      {!reduce && <Atmosphere width={width} height={height} t={time} shown={shown} />}
    </View>
  );
}

// ---- Atmosphere ---------------------------------------------------------------------------
/** Motes: [x, y, size, lives per 24 s, offset]. Fixed layout, so nothing jumps between renders. */
const FAR: [number, number, number, number, number][] = [
  [0.1, 0.62, 2, 2, 0], [0.24, 0.5, 1.5, 2, 0.45], [0.33, 0.72, 1.5, 3, 0.2],
  [0.72, 0.6, 2, 2, 0.7], [0.83, 0.46, 1.5, 3, 0.55], [0.9, 0.68, 2, 2, 0.25], [0.06, 0.4, 1.5, 3, 0.85],
];
/** Out-of-focus motes close to the camera: bigger, softer, fewer. */
const NEAR: [number, number, number, number][] = [[0.16, 0.78, 9, 0.1], [0.86, 0.3, 7, 0.6], [0.66, 0.86, 8, 0.35]];

function Atmosphere({ width, height, t, shown }: { width: number; height: number; t: SharedValue<number>; shown: SharedValue<number> }) {
  // A thin haze in front of the figure's waist, drifting very slowly: depth between Kael and the camera.
  const haze = useAnimatedStyle(() => ({ opacity: shown.value * 0.9, transform: [{ translateX: noise(t.value / 14, 13) * width * 0.04 }] }));
  return (
    <>
      <Animated.View style={[{ position: 'absolute', left: -width * 0.1, top: height * 0.6, width: width * 1.2, height: height * 0.22 }, haze]}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="haze" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#9DB5E0" stopOpacity={0.07} />
              <Stop offset="1" stopColor="#9DB5E0" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx="50%" cy="50%" rx="50%" ry="50%" fill="url(#haze)" />
        </Svg>
      </Animated.View>
      {FAR.map(([x, y, size, n, off], i) => (
        <Mote key={`f${i}`} x={x * width} y={y * height} size={size} n={n} off={off} rise={height * 0.2} t={t} shown={shown} peak={0.6} />
      ))}
      {NEAR.map(([x, y, size, off], i) => (
        <Mote key={`n${i}`} x={x * width} y={y * height} size={size} n={1} off={off} rise={height * 0.1} t={t} shown={shown} peak={0.16} soft />
      ))}
    </>
  );
}

function Mote({ x, y, size, n, off, rise, t, shown, peak, soft }: { x: number; y: number; size: number; n: number; off: number; rise: number; t: SharedValue<number>; shown: SharedValue<number>; peak: number; soft?: boolean }) {
  const st = useAnimatedStyle(() => {
    const p = ((t.value / 24) * n + off) % 1; // this mote's own life, 0→1
    // Fade in, drift up on a slight curve, fade out: never a hard pop at either end.
    const life = p < 0.2 ? p / 0.2 : p > 0.75 ? (1 - p) / 0.25 : 1;
    return { opacity: shown.value * life * peak, transform: [{ translateY: -rise * p }, { translateX: Math.sin(p * TAU) * 5 }] };
  });
  if (soft) {
    return (
      <Animated.View style={[{ position: 'absolute', left: x, top: y, width: size * 2, height: size * 2 }, st]}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id={`bokeh${size}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#DCE7FF" stopOpacity={1} />
              <Stop offset="1" stopColor="#DCE7FF" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="50%" cy="50%" r="50%" fill={`url(#bokeh${size})`} />
        </Svg>
      </Animated.View>
    );
  }
  return <Animated.View style={[{ position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: size, backgroundColor: '#DCE7FF' }, st]} />;
}

// ---- Character callout --------------------------------------------------------------------
/**
 * A game-style callout on Kael himself: his name and starting level, tied to him by a hairline.
 * It describes the character, not the visitor, so it never suggests a saved level.
 */
function Callout({ width, height, shown, t }: { width: number; height: number; shown: SharedValue<number>; t: SharedValue<number> }) {
  // Anchor: the top of Kael's pauldron. The label sits in the empty space above it, right of his hair.
  const ax = width * 0.8;
  const ay = height * 0.383;
  const labelRight = width * 0.045;
  const labelTop = height * 0.2;
  const lineTop = labelTop + 52;
  const wrap = useAnimatedStyle(() => ({ opacity: shown.value }));
  // One light sweep along the empty XP line every 12 s (twice per scene cycle), resting the other 10.5 s.
  const sweep = useAnimatedStyle(() => {
    const p = (t.value / 12) % 1;
    const run = Math.min(1, p / 0.13);
    return { opacity: p < 0.13 ? Math.sin(run * Math.PI) : 0, transform: [{ translateX: -20 + run * 84 }] };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, wrap]}
      accessible accessibilityLabel="Kael, level 1, Initiate. Every hero in ASCEND starts at level 1.">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Line x1={width - labelRight - 30} y1={lineTop} x2={ax} y2={ay} stroke={STEEL} strokeOpacity={0.45} strokeWidth={1} />
        <Circle cx={ax} cy={ay} r={2.5} fill="#E6EEFF" />
        <Circle cx={ax} cy={ay} r={6} fill="none" stroke={STEEL} strokeOpacity={0.5} strokeWidth={1} />
      </Svg>
      <View style={{ position: 'absolute', right: labelRight, top: labelTop, alignItems: 'flex-end', gap: 3 }}>
        <Txt v="hudS" color={STEEL} maxFontSizeMultiplier={1} style={{ fontFamily: fonts.bold, letterSpacing: 2.6, fontSize: 11 }}>KAEL</Txt>
        <Txt v="bodyS" color="#AAB3C4" maxFontSizeMultiplier={1} style={{ fontSize: 11, lineHeight: 14 }}>Lv 1 · Initiate</Txt>
        <View style={s.track}>
          <Animated.View style={[s.shine, sweep]}>
            <LinearGradient colors={['rgba(143,176,232,0)', 'rgba(214,228,255,0.95)', 'rgba(143,176,232,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
      </View>
    </Animated.View>
  );
}

// ---- Brand ------------------------------------------------------------------------------
/** Google's standard "G" for the sign-in button (brand colours as Google specifies them). */
export function GoogleG({ size = 18 }: { size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </Svg>
    </View>
  );
}

/** A faint ground light where the art fades to black: gives Kael somewhere to stand. */
export function GroundLight({ width, y }: { width: number; y: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: y - 60, width, height: 120 }}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="ground" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={STEEL} stopOpacity={0.06} />
            <Stop offset="1" stopColor={STEEL} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={width / 2} cy={60} rx={width * 0.55} ry={40} fill="url(#ground)" />
      </Svg>
    </View>
  );
}

const s = StyleSheet.create({
  edge: { position: 'absolute', top: 0, bottom: 0 },
  track: { width: 64, height: 2, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden', marginTop: 4 },
  shine: { position: 'absolute', top: 0, bottom: 0, width: 22 },
});

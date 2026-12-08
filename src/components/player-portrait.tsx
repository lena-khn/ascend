import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useId, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { drift, hash01, useLivingClock } from '@/characters/living';
import { figureTransform, KaelSway } from '@/components/kael-art';
import { colors } from '@/theme';

// The player's character inside the app, drawn from the same approved key art as the welcome screen
// so Kael looks and moves the same everywhere (src/components/kael-art.tsx): breathing that changes
// its pace, a little weight drift, hair and cape that sway and lag on their own, on a clock that never
// loops and pauses when the screen is hidden. When you earn XP he acknowledges it: a slight lift, his
// hair and cape swing and settle, and the light behind him swells. Reduce Motion keeps him still.

/** The approved Kael key art (1024×1536), shared with the welcome screen. */
const KAEL_HERO = require('../../assets/welcome/kael-hero.webp');
const KAEL = { aspect: 1.5 } as const;

const sine = Easing.inOut(Easing.sin);

/** Where the art blends into the panel behind it. */
export const PANEL = '#05070A';

type Props = {
  /** Height of the illustration (its width follows the 2:3 art). */
  height: number;
  /** Changes in this number (e.g. total XP) make the backlight swell once. */
  pulseOn?: number;
  /** Fade the left edge into the panel (for text set beside him). */
  fadeLeft?: boolean;
  /** Fade the top and both sides too (a centred showcase on a coloured backdrop). */
  fadeSides?: boolean;
  /** Strength of the backlight, 0–1 (the equipped aura cosmetic). Default a calm 0.5. */
  aura?: number;
  /** Colour the art fades into at the bottom and left. */
  base?: string;
  /** Colour of the backlight (the equipped aura). Default steel. */
  auraColor?: string;
  /** Idle motion (the equipped animation): breathing, a slow aura pulse, or a passing band of light. */
  motion?: 'breath' | 'pulse' | 'sweep';
};

export function PlayerPortrait({ height, pulseOn, fadeLeft, fadeSides, aura = 0.5, base = PANEL, auraColor = colors.steel, motion = 'breath' }: Props) {
  const { time, breath, reduce } = useLivingClock();
  const kick = useSharedValue(-1000); // clock time of the last XP reaction
  const gid = `portraitGlow${useId().replace(/[^a-zA-Z0-9]/g, '')}`; // unique per portrait (several on one screen)
  const width = height / KAEL.aspect;
  const glow = useSharedValue(0);

  // A reaction to real progress: the backlight swells and settles (never on first render).
  const last = useRef(pulseOn);
  useEffect(() => {
    if (pulseOn === undefined || last.current === undefined || pulseOn <= last.current) { last.current = pulseOn; return; }
    last.current = pulseOn;
    kick.value = time.value;
    glow.value = withSequence(withTiming(1, { duration: reduce ? 0 : 420, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: reduce ? 600 : 1600, easing: sine }));
  }, [pulseOn, reduce, glow, kick, time]);

  const figure = useAnimatedStyle(() => ({ transform: figureTransform(height, time.value, breath.value, time.value - kick.value, 0.007) as never }));
  const rest = 0.35 + 0.5 * aura;
  // Aura Pulse and Light Sweep run on the same living clock as the figure, so they never repeat
  // exactly: the pulse swells when slow noise rises (uneven gaps and strengths), and each sweep starts
  // at a random moment inside its ~7 s slot with a slightly different angle. Reduce Motion: off.
  const pulsing = motion === 'pulse' && !reduce;
  const sweeping = motion === 'sweep' && !reduce;
  const light = useAnimatedStyle(() => {
    let idle = 0;
    if (pulsing) {
      const n = Math.min(1, Math.max(0, (drift(time.value, 0.26, 41) - 0.1) / 0.55));
      idle = 0.75 * n * n * (3 - 2 * n); // smoothstep: soft rise and fall, no edges
    }
    const g = Math.max(glow.value, idle);
    return { opacity: Math.min(1, rest + (1 - rest) * g), transform: [{ scale: 1 + 0.06 * g }] };
  });
  const band = useAnimatedStyle(() => {
    if (!sweeping) return { opacity: 0 };
    const SLOT = 7, DUR = 2.6;
    const slot = Math.floor(time.value / SLOT);
    const u = (time.value - slot * SLOT - hash01(slot, 53) * (SLOT - DUR)) / DUR;
    if (u <= 0 || u >= 1) return { opacity: 0 };
    const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; // ease in-out
    const fade = Math.min(1, u * 6, (1 - u) * 6); // no pop at either edge
    return { opacity: fade, transform: [{ translateX: (-1 + 2 * e) * width * 1.1 }, { rotate: `${18 + hash01(slot, 71) * 8 - 4}deg` }] };
  });

  return (
    <View pointerEvents="none" style={{ width, height }}>
      {/* Cold light behind the head, where the welcome screen has it. */}
      <Animated.View style={[{ position: 'absolute', left: -width * 0.2, top: -height * 0.06, width: width * 1.3, height: width * 1.3 }, light]}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id={gid} cx="50%" cy="42%" r="50%">
              <Stop offset="0" stopColor={auraColor} stopOpacity={0.22} />
              <Stop offset="0.5" stopColor={auraColor} stopOpacity={0.07} />
              <Stop offset="1" stopColor={auraColor} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${gid})`} />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, figure]}>
        <Image source={KAEL_HERO} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} accessibilityIgnoresInvertColors
          accessibilityLabel="Your character, Kael" />
        {!reduce && <KaelSway width={width} time={time} kick={kick} />}
      </Animated.View>
      {motion === 'sweep' && (
        <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
          <Animated.View style={[{ position: 'absolute', top: -height * 0.1, bottom: -height * 0.1, left: width * 0.35, width: width * 0.3 }, band]}>
            <LinearGradient colors={['rgba(220,230,248,0)', 'rgba(220,230,248,0.09)', 'rgba(220,230,248,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
      )}
      {fadeLeft && <LinearGradient colors={[base, `${base}00`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: width * 0.45 }} />}
      {fadeSides && (
        <>
          <LinearGradient colors={[base, `${base}00`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: width * 0.18 }} />
          <LinearGradient colors={[`${base}00`, base]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: width * 0.18 }} />
          <LinearGradient colors={[base, `${base}00`]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: height * 0.1 }} />
        </>
      )}
      <LinearGradient colors={[`${base}00`, base]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.3 }} />
    </View>
  );
}

/**
 * A panel with the character on the right and your content on the left, faded into one scene.
 * Used wherever the player is shown at a glance (Profile, Journey) so it looks the same everywhere.
 */
export function CharacterBanner({ height = 200, pulseOn, children }: { height?: number; pulseOn?: number; children: React.ReactNode }) {
  const art = Math.round(height * 1.55);
  return (
    <View style={{ height, borderRadius: 18, overflow: 'hidden', backgroundColor: PANEL, borderWidth: 1, borderColor: colors.borderSubtle }}>
      <View pointerEvents="none" style={{ position: 'absolute', right: -art * 0.1, top: -height * 0.04 }}><PlayerPortrait height={art} pulseOn={pulseOn} fadeLeft /></View>
      <LinearGradient pointerEvents="none" colors={[PANEL, 'rgba(5,7,10,0.8)', 'rgba(5,7,10,0)']} locations={[0, 0.45, 0.75]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      <View style={{ flex: 1, padding: 18, maxWidth: '66%' }}>{children}</View>
    </View>
  );
}

/**
 * Kael's face, cropped from the same approved key art: for small identity spots (Profile header)
 * where a full portrait would repeat the Home hero. A thin steel ring, no glow.
 */
export function PlayerAvatar({ size = 64 }: { size?: number }) {
  const w = size * 2.7;
  const h = w * KAEL.aspect;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: PANEL, borderWidth: 1, borderColor: 'rgba(143,176,232,0.35)' }}>
      <Image source={KAEL_HERO} accessibilityIgnoresInvertColors accessibilityLabel="Your character, Kael" transition={0}
        style={{ position: 'absolute', width: w, height: h, left: size / 2 - w * 0.47, top: size / 2 - h * 0.235 }} contentFit="cover" />
    </View>
  );
}

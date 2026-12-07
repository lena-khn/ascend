import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '@/theme';

// The player's character inside the app, drawn from the same approved key art as the welcome screen
// so Kael looks identical everywhere. Until the animated rig (src/characters, built in another
// session) is ready, motion is what one flat illustration can do well: slow breathing, and a cold
// light that swells behind him when you earn XP. Reduce Motion keeps him still.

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
};

export function PlayerPortrait({ height, pulseOn, fadeLeft, fadeSides, aura = 0.5, base = PANEL }: Props) {
  const reduce = useReducedMotion();
  const width = height / KAEL.aspect;
  const breath = useSharedValue(0);
  const glow = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    breath.value = withRepeat(withTiming(1, { duration: 2700, easing: sine }), -1, true);
  }, [reduce, breath]);

  // A reaction to real progress: the backlight swells and settles (never on first render).
  const last = useRef(pulseOn);
  useEffect(() => {
    if (pulseOn === undefined || last.current === undefined || pulseOn <= last.current) { last.current = pulseOn; return; }
    last.current = pulseOn;
    glow.value = withSequence(withTiming(1, { duration: reduce ? 0 : 420, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: reduce ? 600 : 1600, easing: sine }));
  }, [pulseOn, reduce, glow]);

  const figure = useAnimatedStyle(() => {
    const s = 1 + 0.008 * breath.value;
    return { transform: [{ translateY: (-height * (s - 1)) / 2 }, { scale: s }] };
  });
  const rest = 0.35 + 0.5 * aura;
  const light = useAnimatedStyle(() => ({ opacity: Math.min(1, rest + (1 - rest) * glow.value), transform: [{ scale: 1 + 0.06 * glow.value }] }));

  return (
    <View pointerEvents="none" style={{ width, height }}>
      {/* Cold light behind the head, where the welcome screen has it. */}
      <Animated.View style={[{ position: 'absolute', left: -width * 0.2, top: -height * 0.06, width: width * 1.3, height: width * 1.3 }, light]}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="portraitGlow" cx="50%" cy="42%" r="50%">
              <Stop offset="0" stopColor={colors.steel} stopOpacity={0.22} />
              <Stop offset="0.5" stopColor={colors.steel} stopOpacity={0.07} />
              <Stop offset="1" stopColor={colors.steel} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#portraitGlow)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, figure]}>
        <Image source={KAEL_HERO} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} accessibilityIgnoresInvertColors
          accessibilityLabel="Your character, Kael" />
      </Animated.View>
      {fadeLeft && <LinearGradient colors={[base, `${base}00`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: width * 0.32 }} />}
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

import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';

import { fonts } from '@/theme';
import { easing } from '@/theme/motion';

// Small, calm motion pieces shared across the app. Everything animates transforms and opacity on
// the UI thread (no layout, no React re-renders per frame) and steps aside for reduce motion.

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** How far it sinks while held (0.97 = 3 %). */
  scaleTo?: number;
  /** Opacity while held. */
  dimTo?: number;
};

/** A Pressable that eases down a touch while held and back on release. */
export function PressScale({ style, children, scaleTo = 0.97, dimTo = 0.9, onPressIn, onPressOut, disabled, ...rest }: PressScaleProps) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  const st = useAnimatedStyle(() => ({
    opacity: 1 - (1 - dimTo) * p.value,
    transform: [{ scale: reduce ? 1 : 1 - (1 - scaleTo) * p.value }],
  }));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => { p.value = withTiming(1, { duration: 90, easing: easing.standard }); onPressIn?.(e); }}
      onPressOut={(e) => { p.value = withTiming(0, { duration: 180, easing: easing.standard }); onPressOut?.(e); }}
      style={[style, st]}>
      {children}
    </AnimatedPressable>
  );
}

/** Fades content up into place on first mount; `index` staggers siblings. */
export function Appear({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  return (
    <Animated.View entering={reduce ? undefined : FadeInDown.delay(Math.min(index, 8) * 55).duration(340).easing(easing.enter)} style={style}>
      {children}
    </Animated.View>
  );
}

/** A soft, never-ending flicker for the streak flame. Off with reduce motion or when `on` is false. */
export function Flicker({ on = true, children }: { on?: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!on || reduce) return;
    t.value = withRepeat(withSequence(
      withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }),
      withTiming(-0.6, { duration: 600, easing: Easing.inOut(Easing.quad) }),
      withTiming(0, { duration: 500, easing: Easing.inOut(Easing.quad) }),
    ), -1, false);
    return () => { cancelAnimation(t); t.value = 0; };
  }, [on, reduce, t]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.06 * Math.abs(t.value) }, { rotate: `${t.value * 4}deg` }, { translateY: -1.5 * Math.abs(t.value) }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

/**
 * Calls `play` when `on` turns true, or on mount when it turned true moments ago (`at`, a timestamp).
 * The second case matters in lists that move an item when it changes: ticking a habit moves it from
 * "To do" to "Done", so the card that should celebrate is a brand-new one that mounts already done.
 */
export function useOnTurnOn(on: boolean, at: number | undefined, play: () => void) {
  const was = useRef(on);
  const mounted = useRef(false);
  useEffect(() => {
    const first = !mounted.current;
    mounted.current = true;
    const rose = on && !was.current;
    was.current = on;
    const fresh = first && on && at !== undefined && Date.now() - at < 1500;
    if (rose || fresh) play();
  }, [on, at, play]);
}

const SPARKS = 8;

function Spark({ t, angle, color, radius }: { t: SharedValue<number>; angle: number; color: string; radius: number }) {
  const st = useAnimatedStyle(() => {
    const d = radius * (0.45 + 0.55 * t.value);
    return {
      opacity: t.value <= 0 ? 0 : 1 - t.value,
      transform: [{ translateX: Math.cos(angle) * d }, { translateY: Math.sin(angle) * d }, { scale: 1 - 0.6 * t.value }],
    };
  });
  return <Animated.View style={[{ position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: color }, st]} />;
}

/**
 * A one-shot ring and spark burst, played when `fire` turns true (see useOnTurnOn; `at` is when).
 * Items that were already done stay still. Render it behind the element it frames.
 */
export function Burst({ fire, at, color, size = 48 }: { fire: boolean; at?: number; color: string; size?: number }) {
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  const play = useCallback(() => {
    if (reduce) return;
    t.set(0);
    t.set(withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) }));
  }, [reduce, t]);
  useOnTurnOn(fire, at, play);
  const ring = useAnimatedStyle(() => ({
    opacity: t.value <= 0 || t.value >= 1 ? 0 : 0.55 * (1 - t.value),
    transform: [{ scale: 0.7 + 1.1 * t.value }],
  }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color }, ring]} />
      {Array.from({ length: SPARKS }, (_, i) => <Spark key={i} t={t} angle={(i / SPARKS) * Math.PI * 2 - Math.PI / 2} color={color} radius={size * 0.85} />)}
    </View>
  );
}

/**
 * "+20 XP" that rises from the thing you just tapped and fades. Reward next to the thumb, not only in
 * a toast at the top. Plays once when `fire` turns true (see useOnTurnOn); with reduce motion it simply
 * appears and fades without moving.
 */
export function XpFloat({ fire, at, amount, color }: { fire: boolean; at?: number; amount: number; color: string }) {
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  const play = useCallback(() => {
    if (amount <= 0) return;
    t.set(0);
    t.set(withTiming(1, { duration: reduce ? 900 : 1100, easing: Easing.out(Easing.cubic) }));
  }, [amount, reduce, t]);
  useOnTurnOn(fire, at, play);
  const st = useAnimatedStyle(() => ({
    opacity: t.value <= 0 || t.value >= 1 ? 0 : t.value < 0.15 ? t.value / 0.15 : 1 - (t.value - 0.15) / 0.85,
    transform: [{ translateY: reduce ? 0 : -24 * t.value }, { scale: reduce ? 1 : 0.85 + 0.25 * Math.min(1, t.value * 3) }],
  }));
  if (amount <= 0) return null;
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
      style={[{ position: 'absolute', top: 13, right: 56, width: 76, alignItems: 'flex-end' }, st]}>
      <Animated.View style={{ paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.Text allowFontScaling={false} numberOfLines={1} style={{ color: '#0A0A0A', fontSize: 12, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] }}>+{amount} XP</Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

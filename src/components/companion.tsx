import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { colors, radius } from '@/theme';

// The companion's body shapes (its own character design; the app logo is the eagle in eagle.tsx).
const FALCON_PATHS = {
  leftWing: 'M32 31 3 12l9 21 15 6z',
  rightWing: 'M32 31 61 12l-9 21-15 6z',
  tail: 'M27 39 32 59l5-20-5-8z',
  head: 'M32 17l4.5 7.5L32 31l-4.5-6.5z',
} as const;

export type Mood = 'happy' | 'proud' | 'cheer' | 'sleepy' | 'calm';

/**
 * The falcon companion: the ASCEND falcon with a face and a mood.
 * Proud adds sparkles, cheer raises the wings, sleepy closes the eyes.
 */
export function Falcon({ mood = 'happy', size = 72 }: { mood?: Mood; size?: number }) {
  const reduce = useReducedMotion();
  const bob = useSharedValue(0);
  useEffect(() => {
    if (reduce || mood === 'sleepy') return;
    bob.value = withRepeat(withSequence(withTiming(-4, { duration: 900, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 900, easing: Easing.inOut(Easing.quad) })), -1, false);
  }, [bob, reduce, mood]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));
  const wing = mood === 'cheer' ? -6 : 0;
  return (
    <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, alignItems: 'center', justifyContent: 'center' }, st]}>
      <Svg width={size * 0.92} height={size * 0.92} viewBox="2 4 60 60" accessibilityLabel={`Falcon companion, ${mood}`}>
        <Defs>
          <LinearGradient id="cmp" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="1" stopColor="#9C9C9C" />
          </LinearGradient>
        </Defs>
        <G transform={`translate(0 ${wing})`}><Path d={FALCON_PATHS.leftWing} fill="url(#cmp)" /><Path d={FALCON_PATHS.rightWing} fill="url(#cmp)" /></G>
        <Path d={FALCON_PATHS.tail} fill="#BDBDBD" />
        {/* A rounder head than the logo so the face reads at small sizes */}
        <Path d="M32 13.5c5 0 8.5 3.8 8.5 8.8 0 5.6-4 9.7-8.5 9.7s-8.5-4.1-8.5-9.7c0-5 3.5-8.8 8.5-8.8z" fill="#FFFFFF" stroke="#BDBDBD" strokeWidth={0.8} />
        <Path d="M30.2 26.2h3.6L32 29.4z" fill="#9C9C9C" />
        {mood === 'sleepy' ? (
          <Path d="M27.2 22.4h3M33.8 22.4h3" stroke="#000000" strokeWidth={1.4} strokeLinecap="round" />
        ) : (
          <><Circle cx={28.8} cy={22.2} r={1.9} fill="#000000" /><Circle cx={35.2} cy={22.2} r={1.9} fill="#000000" />
            <Circle cx={29.4} cy={21.6} r={0.6} fill="#FFFFFF" /><Circle cx={35.8} cy={21.6} r={0.6} fill="#FFFFFF" /></>
        )}
        {(mood === 'happy' || mood === 'proud' || mood === 'cheer') && <><Circle cx={26.6} cy={25.6} r={1.1} fill="#BDBDBD" opacity={0.6} /><Circle cx={37.4} cy={25.6} r={1.1} fill="#BDBDBD" opacity={0.6} /></>}
        {mood === 'proud' && <G fill={colors.legendary}><Path d="M50 8l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" /><Path d="M12 6l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z" /></G>}
        {mood === 'sleepy' && <Path d="M44 10h4l-4 4h4" stroke={colors.textSecondary} strokeWidth={1} fill="none" />}
      </Svg>
    </Animated.View>
  );
}

/** The falcon with a short speech bubble. Used sparingly, at the moments that matter. */
export function Companion({ line, mood = 'happy', size = 76 }: { line: string; mood?: Mood; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Falcon mood={mood} size={size} />
      <Animated.View key={line} entering={FadeIn.duration(260)} style={{ flex: 1, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.lg, borderBottomLeftRadius: 4, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        <Txt v="bodyMStrong">{line}</Txt>
      </Animated.View>
    </View>
  );
}

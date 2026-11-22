import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { FALCON_PATHS, Txt } from '@/components/ui';
import { colors, radius } from '@/theme';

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
    <Animated.View style={[{ width: size, height: size }, st]}>
      <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel={`Falcon companion, ${mood}`}>
        <Defs>
          <LinearGradient id="cmp" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.accentLight} />
            <Stop offset="1" stopColor={colors.accent} />
          </LinearGradient>
        </Defs>
        <G transform={`translate(0 ${wing})`}><Path d={FALCON_PATHS.leftWing} fill="url(#cmp)" /><Path d={FALCON_PATHS.rightWing} fill="url(#cmp)" /></G>
        <Path d={FALCON_PATHS.tail} fill={colors.accent} />
        <Path d={FALCON_PATHS.head} fill={colors.textPrimary} />
        {mood === 'sleepy' ? (
          <Path d="M29.6 23.2h1.6M32.8 23.2h1.6" stroke={colors.bgBase} strokeWidth={0.9} strokeLinecap="round" />
        ) : (
          <><Circle cx={30.4} cy={23.2} r={0.95} fill={colors.bgBase} /><Circle cx={33.6} cy={23.2} r={0.95} fill={colors.bgBase} /></>
        )}
        {(mood === 'happy' || mood === 'proud' || mood === 'cheer') && <Path d="M30.6 26 Q32 27.2 33.4 26" stroke={colors.bgBase} strokeWidth={0.7} fill="none" strokeLinecap="round" />}
        {mood === 'proud' && <G fill={colors.legendary}><Path d="M50 8l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" /><Path d="M12 6l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z" /></G>}
        {mood === 'sleepy' && <Path d="M44 10h4l-4 4h4" stroke={colors.textSecondary} strokeWidth={1} fill="none" />}
      </Svg>
    </Animated.View>
  );
}

/** The falcon with a short speech bubble. Used sparingly, at the moments that matter. */
export function Companion({ line, mood = 'happy', size = 64 }: { line: string; mood?: Mood; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Falcon mood={mood} size={size} />
      <Animated.View key={line} entering={FadeIn.duration(260)} style={{ flex: 1, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.lg, borderBottomLeftRadius: 4, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        <Txt v="bodyMStrong">{line}</Txt>
      </Animated.View>
    </View>
  );
}

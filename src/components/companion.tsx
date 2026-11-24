import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';

import { EagleMark } from '@/components/eagle';
import { Txt } from '@/components/ui';
import { colors, radius } from '@/theme';

export type Mood = 'happy' | 'proud' | 'cheer' | 'sleepy' | 'calm';

/**
 * The companion: the ASCEND eagle in a round badge, with a mood.
 * Proud adds two small sparkles, cheer lifts the eagle, sleepy dims it and stops the bob.
 * (Still exported as Falcon so existing screens don't change.)
 */
export function Falcon({ mood = 'happy', size = 72 }: { mood?: Mood; size?: number }) {
  const reduce = useReducedMotion();
  const bob = useSharedValue(0);
  useEffect(() => {
    if (reduce || mood === 'sleepy') return;
    bob.value = withRepeat(withSequence(withTiming(-4, { duration: 900, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 900, easing: Easing.inOut(Easing.quad) })), -1, false);
    return () => { cancelAnimation(bob); bob.value = 0; };
  }, [bob, reduce, mood]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));
  const lift = mood === 'cheer' ? -size * 0.05 : 0;
  return (
    <Animated.View accessibilityLabel={`Eagle companion, ${mood}`} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, alignItems: 'center', justifyContent: 'center' }, st]}>
      <View style={{ transform: [{ translateY: lift }], opacity: mood === 'sleepy' ? 0.55 : 1 }}>
        <EagleMark size={size * 0.74} />
      </View>
      {(mood === 'proud' || mood === 'sleepy') && (
        <Svg width={size} height={size} viewBox="0 0 64 64" style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
          {mood === 'proud' && <G fill={colors.legendary}><Path d="M50 8l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" /><Path d="M12 9l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z" /></G>}
          {mood === 'sleepy' && <Path d="M46 9h4l-4 4h4" stroke={colors.textSecondary} strokeWidth={1} fill="none" />}
        </Svg>
      )}
    </Animated.View>
  );
}

/** The companion with a short speech bubble. Used sparingly, at the moments that matter. */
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

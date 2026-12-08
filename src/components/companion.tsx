import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';

import { drift, useLivingClock } from '@/characters/living';
import { EagleMark } from '@/components/eagle';
import { Txt } from '@/components/ui';
import { colors, radius } from '@/theme';

export type Mood = 'happy' | 'proud' | 'cheer' | 'sleepy' | 'calm';

/**
 * The companion: the ASCEND eagle in a round badge, with a mood.
 * It hovers on a living clock (never a fixed loop): a soft rise and fall with a slight bank, as a bird
 * holding still in the air does. Proud adds two small sparkles, cheer lifts it, sleepy dims it and lets
 * it settle. Mood changes ease over a moment instead of snapping. Reduce Motion: still.
 * (Still exported as Falcon so existing screens don't change.)
 */
export function Falcon({ mood = 'happy', size = 72 }: { mood?: Mood; size?: number }) {
  const { time, reduce } = useLivingClock(mood !== 'sleepy');
  // how awake the hover is (0 asleep → 1), and the cheer lift: both ease when the mood changes
  const awake = useSharedValue(mood === 'sleepy' ? 0 : 1);
  const lifted = useSharedValue(mood === 'cheer' ? 1 : 0);
  useEffect(() => {
    const ease = { duration: reduce ? 0 : 520, easing: Easing.bezier(0.2, 0, 0, 1) };
    awake.value = withTiming(mood === 'sleepy' ? 0 : 1, ease);
    lifted.value = withTiming(mood === 'cheer' ? 1 : 0, ease);
  }, [mood, reduce, awake, lifted]);
  const st = useAnimatedStyle(() => {
    const t = time.value;
    const a = awake.value;
    const y = (drift(t, 0.32, 41) * 3 - 1) * a; // rises and falls about 3 pt, never on a fixed beat
    return { transform: [{ translateY: y - size * 0.05 * lifted.value }, { rotate: `${drift(t, 0.21, 42) * 2.2 * a}deg` }] };
  });
  return (
    <Animated.View accessibilityLabel={`Eagle companion, ${mood}`} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, alignItems: 'center', justifyContent: 'center' }, st]}>
      <View style={{ opacity: mood === 'sleepy' ? 0.55 : 1 }}>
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

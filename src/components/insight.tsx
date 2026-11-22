import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useEffect } from 'react';

import { Txt } from '@/components/ui';
import { colors, radius } from '@/theme';
import { duration, easing } from '@/theme/motion';

/** Big glowing headline number, like the reference insight screens. */
export function GlowNumber({ children, color = colors.accent }: { children: ReactNode; color?: string }) {
  return (
    <Animated.View entering={FadeInDown.duration(duration.celebrate).easing(easing.enter)}>
      <Txt v="hudXL" center color={color} style={{ fontFamily: 'PlusJakartaSans_700Bold', fontSize: 56, lineHeight: 64, letterSpacing: -2, textShadowColor: color, textShadowRadius: 22 }}>{children}</Txt>
    </Animated.View>
  );
}

/** Tall rounded bar that grows from 0, with a glowing outline when highlighted. */
export function GrowBar({ pct, label, sub, highlight, valueLabel, delay = 0 }: { pct: number; label: string; sub?: string; highlight?: boolean; valueLabel: string; delay?: number }) {
  const reduce = useReducedMotion();
  const h = useSharedValue(reduce ? pct : 0);
  useEffect(() => { h.value = reduce ? pct : withDelay(delay, withTiming(pct, { duration: duration.celebrate, easing: easing.standard })); }, [pct, reduce, h, delay]);
  const st = useAnimatedStyle(() => ({ height: `${h.value * 100}%` }));
  const c = highlight ? colors.accent : colors.textTertiary;
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 10 }}>
      <View style={{ height: 260, width: 92, justifyContent: 'flex-end' }}>
        <Animated.View style={[{ width: 92, borderRadius: radius.lg, borderWidth: 1.5, borderColor: c, backgroundColor: highlight ? colors.accentSoft : colors.bgElevated, alignItems: 'center', paddingTop: 10 }, highlight && { shadowColor: c, shadowOpacity: 0.8, shadowRadius: 20, shadowOffset: { width: 0, height: 0 }, elevation: 10 }, st]}>
          <Txt v="hudS" color={highlight ? colors.accentLight : colors.textSecondary}>{valueLabel}</Txt>
        </Animated.View>
      </View>
      <Animated.View entering={FadeInUp.delay(delay + 300).duration(duration.slow)} style={{ alignItems: 'center' }}>
        <Txt v="hudS" color={highlight ? colors.accentLight : colors.textSecondary} center>{label}</Txt>
        {sub && <Txt v="hudS" color={colors.textTertiary} center>{sub}</Txt>}
      </Animated.View>
    </View>
  );
}

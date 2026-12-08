import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { addDays, dateKey, daysBetween } from '@/lib/dates';
import { colors } from '@/theme';

/**
 * A goal's streak wheel: one segment per day from the start to the deadline (one per week for
 * goals longer than ~4 months, so segments stay visible). A segment lights up on a day you worked
 * on the goal; today is outlined; days still to come are dim. The middle shows your current streak.
 * `preview` draws the empty wheel for a goal that doesn't exist yet (the new-goal screen).
 */
export function StreakWheel({ start, end, active, size = 220, preview }: { start: string; end: string; active?: ReadonlySet<string>; size?: number; preview?: boolean }) {
  const reduce = useReducedMotion();
  const today = dateKey();
  const total = Math.max(1, daysBetween(start, end) + 1);
  const weekly = total > 120;
  const n = weekly ? Math.ceil(total / 7) : total;
  const lit = active ?? EMPTY;

  const segs = useMemo(() => Array.from({ length: n }, (_, i) => {
    const days = weekly ? Array.from({ length: 7 }, (_, k) => addDays(start, i * 7 + k)).filter((d) => daysBetween(d, end) >= 0) : [addDays(start, i)];
    const on = days.some((d) => lit.has(d));
    const isToday = days.includes(today);
    const future = daysBetween(today, days[0]) > 0;
    return { on, isToday, future };
  }), [n, weekly, start, end, lit, today]);

  const streak = useMemo(() => {
    let d = lit.has(today) ? today : addDays(today, -1);
    let c = 0;
    while (lit.has(d) && daysBetween(start, d) >= 0) { c++; d = addDays(d, -1); }
    return c;
  }, [lit, today, start]);
  const worked = useMemo(() => [...lit].filter((d) => daysBetween(start, d) >= 0 && daysBetween(d, end) >= 0).length, [lit, start, end]);

  // Entrance: the wheel turns into place and settles, then the middle fades up.
  const spin = useSharedValue(reduce ? 1 : 0);
  const mid = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return;
    spin.value = 0; mid.value = 0;
    spin.value = withSpring(1, { damping: 16, stiffness: 90 });
    mid.value = withDelay(220, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
  }, [n, reduce, spin, mid]);
  const wheel = useAnimatedStyle(() => ({ opacity: Math.min(1, spin.value * 1.6), transform: [{ rotate: `${(1 - spin.value) * -40}deg` }, { scale: 0.92 + 0.08 * spin.value }] }));
  const center = useAnimatedStyle(() => ({ opacity: mid.value, transform: [{ translateY: (1 - mid.value) * 6 }] }));

  const r = size / 2 - 10;
  const c = size / 2;
  const stroke = n > 60 ? 9 : 12;
  const gapDeg = n > 90 ? 0.9 : n > 40 ? 1.6 : 3;
  const step = 360 / n;
  const arc = (i: number) => {
    const a0 = -90 + i * step + gapDeg / 2;
    const a1 = -90 + (i + 1) * step - gapDeg / 2;
    const p = (deg: number) => { const rad = (deg * Math.PI) / 180; return `${(c + r * Math.cos(rad)).toFixed(2)} ${(c + r * Math.sin(rad)).toFixed(2)}`; };
    return `M ${p(a0)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p(a1)}`;
  };

  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <View style={{ width: size, height: size }} accessible accessibilityLabel={preview ? `A wheel of ${total} days` : `${streak} day streak. Worked on ${worked} of ${total} days.`}>
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, wheel]}>
          <Svg width={size} height={size}>
            <Circle cx={c} cy={c} r={r - stroke - 6} fill={colors.bgSurface} />
            {segs.map((sg, i) => (
              <Path key={i} d={arc(i)} fill="none" strokeLinecap="butt" strokeWidth={stroke}
                stroke={sg.on ? colors.steel : sg.future || preview ? colors.bgRaised : colors.bgElevated} opacity={sg.future && !preview ? 0.55 : 1} />
            ))}
            {!preview && segs.map((sg, i) => sg.isToday ? <Path key={`t${i}`} d={arc(i)} fill="none" stroke={colors.textPrimary} strokeWidth={stroke + 5} strokeOpacity={0.9} strokeLinecap="butt" /> : null)}
            {!preview && segs.map((sg, i) => sg.isToday ? <Path key={`ti${i}`} d={arc(i)} fill="none" stroke={sg.on ? colors.steel : colors.bgBase} strokeWidth={stroke - 1} strokeLinecap="butt" /> : null)}
          </Svg>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }, center]}>
          {preview ? (
            <>
              <Txt v="hudL">{total}</Txt>
              <Txt v="caption" color={colors.textTertiary}>{weekly ? `DAYS · ${n} WEEKS` : 'DAYS'}</Txt>
            </>
          ) : (
            <>
              <Txt v="hudL" color={streak ? colors.textPrimary : colors.textSecondary}>{streak}</Txt>
              <Txt v="caption" color={colors.textTertiary}>DAY STREAK</Txt>
            </>
          )}
        </Animated.View>
      </View>
      {!preview && <Txt v="bodyS" color={colors.textSecondary} center>{worked} of {total} days worked{daysBetween(today, end) > 0 ? ` · ${daysBetween(today, end)} to go` : ''}</Txt>}
    </View>
  );
}

const EMPTY: ReadonlySet<string> = new Set();

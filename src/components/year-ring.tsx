import { memo, useMemo, useState } from 'react';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, runOnJS, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';

import { tap, Txt } from '@/components/ui';
import { fromKey, prettyDate } from '@/lib/dates';
import { colors, fonts, tint } from '@/theme';
import { easing } from '@/theme/motion';

export const RING_DAYS = 365;
export type RingDay = { date: string; planned: number; done: number; perfect: boolean; active: boolean; inStreak: boolean };

const N = RING_DAYS;
const MONTH_LETTER = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
// Web: let the browser keep vertical page scrolling when a swipe starts on the ring. Gesture
// Handler resets the handler's config on every gesture update, which wipes the detector-level
// `touchAction`, so it is passed on the gestures too. The runtime accepts it (it's on Gesture
// Handler's config allow-list); the public config type just doesn't declare it, hence the
// computed key. (A spread isn't allowed here: the worklets Babel plugin rejects it.)
const TOUCH_ACTION: string = 'touchAction';
const SCROLL_Y = Platform.OS === 'web' ? 'pan-y' : undefined;
/** Degrees of turn per point dragged. */
const DRAG = 0.6;

// Geometry. All of these run on the UI thread too, so they are worklets.
/** Day i (0 = a year ago, N-1 = today) sits at this angle; today lands at the top. */
const angleOf = (i: number) => { 'worklet'; return -90 + ((i + 1) / N) * 360; };
/** Rotation that brings day i to the top marker. */
const rotFor = (i: number) => { 'worklet'; return 360 - ((i + 1) / N) * 360; };
/** Day under the top marker for a given rotation (any number of turns). */
const dayAt = (rot: number) => { 'worklet'; return ((Math.round(((360 - rot) / 360) * N) - 1) % N + N) % N; };
/** The equivalent of `target` closest to `from`, so the ring always turns the short way round. */
const nearest = (from: number, target: number) => { 'worklet'; return from + (((((target - from) % 360) + 540) % 360) - 180); };
/** Rotation with the nearest day centred under the marker. */
const snap = (rot: number) => { 'worklet'; return nearest(rot, rotFor(dayAt(rot))); };
/** Turn time grows with distance, within limits, so short hops feel snappy and long ones smooth. */
const turnMs = (deg: number) => { 'worklet'; return Math.min(650, 220 + Math.abs(deg) * 2.2); };

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The ring itself, drawn once per data change and then only rotated by its parent (a transform,
 * never a re-render). The 730 day ticks are merged into one path per colour, so the whole year is
 * a handful of SVG nodes instead of ~800.
 */
const RingTicks = memo(function RingTicks({ days, size }: { days: RingDay[]; size: number }) {
  const paths = useMemo(() => {
    const c = size / 2;
    const R = c - 30;
    const groups = new Map<string, { stroke: string; width: number; d: string[] }>();
    const add = (stroke: string, width: number, seg: string) => {
      const k = `${width}|${stroke}`;
      let g = groups.get(k);
      if (!g) { g = { stroke, width, d: [] }; groups.set(k, g); }
      g.d.push(seg);
    };
    const seg = (cos: number, sin: number, from: number, to: number) => `M${r2(c + cos * from)} ${r2(c + sin * from)}L${r2(c + cos * to)} ${r2(c + sin * to)}`;
    days.forEach((d, i) => {
      const a = (angleOf(i) * Math.PI) / 180;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const ratio = d.planned ? Math.min(1, d.done / d.planned) : d.active ? 1 : 0;
      // Quantise the brightness so similar days share one path.
      const level = Math.round(ratio * 10) / 10;
      const outer = d.perfect ? colors.accent : d.done > 0 ? tint('#FFFFFF', 0.25 + level * 0.45) : d.planned > 0 ? colors.bgRaised : colors.bgElevated;
      add(outer, 1.6, seg(cos, sin, R - 30, R));
      add(d.inStreak ? colors.accentLight : colors.bgElevated, 1.6, seg(cos, sin, R - 44, R - 36));
      if (i > 0 && d.date.endsWith('-01')) add(colors.borderStrong, 1, seg(cos, sin, R - 50, R + 6));
    });
    return [...groups.values()].map((g) => ({ ...g, d: g.d.join('') }));
  }, [days, size]);
  return (
    <Svg width={size} height={size}>
      {paths.map((p) => <Path key={`${p.width}|${p.stroke}`} d={p.d} stroke={p.stroke} strokeWidth={p.width} fill="none" />)}
    </Svg>
  );
});

/** One month initial. It rides on the turning ring but counter-rotates, so it always stays upright. */
const MonthLabel = memo(function MonthLabel({ x, y, letter, rot }: { x: number; y: number; letter: string; rot: SharedValue<number> }) {
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-rot.value}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - 10, top: y - 10, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }, upright]}>
      <Txt v="caption" color={colors.textTertiary} style={{ fontSize: 12, lineHeight: 16, fontFamily: fonts.semibold }}>{letter}</Txt>
    </Animated.View>
  );
});

/** Follows the day under the marker. Only this small piece re-renders while the ring turns. */
function useDayUnderMarker(rot: SharedValue<number>) {
  const [sel, setSel] = useState(() => dayAt(rot.value));
  useAnimatedReaction(() => dayAt(rot.value), (cur, prev) => { if (cur !== prev) runOnJS(setSel)(cur); });
  return sel;
}

function RingCenter({ rot, days, current }: { rot: SharedValue<number>; days: RingDay[]; current: number }) {
  const sel = useDayUnderMarker(rot);
  const d = days[sel];
  const isToday = sel === N - 1;
  if (!d) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
      {isToday ? (
        <>
          <Txt v="hudXL" style={{ fontSize: 64, lineHeight: 70 }}>{current}</Txt>
          <Txt v="hudS" color={colors.textSecondary} style={{ letterSpacing: 2 }}>DAY STREAK</Txt>
        </>
      ) : (
        <>
          <Txt v="hudXL" style={{ fontSize: 52, lineHeight: 58 }}>{d.planned ? `${Math.min(d.done, d.planned)}/${d.planned}` : d.done}</Txt>
          <Txt v="hudS" color={colors.textSecondary} style={{ letterSpacing: 2 }}>{d.perfect ? 'PERFECT DAY' : d.planned ? 'HABITS DONE' : d.done ? 'BONUS DAY' : 'REST DAY'}</Txt>
        </>
      )}
      <Txt v="bodyM" color={colors.textSecondary}>{isToday ? `Today, ${prettyDate(d.date).split(', ')[1]}` : prettyDate(d.date)}</Txt>
    </View>
  );
}

function RingHint({ rot, onBack }: { rot: SharedValue<number>; onBack: () => void }) {
  const [isToday, setIsToday] = useState(true);
  useAnimatedReaction(() => dayAt(rot.value) === N - 1, (cur, prev) => { if (cur !== prev) runOnJS(setIsToday)(cur); });
  return isToday
    ? <Txt v="bodyS" color={colors.textTertiary}>Drag to turn · tap a day</Txt>
    : <Pressable onPress={onBack} hitSlop={8} accessibilityRole="button"><Txt v="bodyS" color={colors.textSecondary}>Back to today</Txt></Pressable>;
}

/**
 * The year as a ring. Drag sideways to turn it (with momentum and a soft snap to the nearest
 * day), tap a day to bring it to the marker. Everything that moves runs on the UI thread, so the
 * ring keeps up with the finger even while the JS thread is busy, and vertical drags fall through
 * to the page scroll.
 */
export function YearRing({ days, current }: { days: RingDay[]; current: number }) {
  const { width } = useWindowDimensions();
  const size = Math.min(width - 72, 340);
  const c = size / 2;
  const R = c - 30;
  const reduce = useReducedMotion();
  const rot = useSharedValue(0);
  const start = useSharedValue(0);

  const turnTo = (target: number) => {
    'worklet';
    const to = nearest(rot.value, target);
    cancelAnimation(rot);
    rot.value = reduce ? to : withTiming(to, { duration: turnMs(to - rot.value), easing: easing.standard });
  };

  const pan = usePanGesture({
    [TOUCH_ACTION]: SCROLL_Y,
    activeOffsetX: [-8, 8],
    failOffsetY: [-12, 12],
    onActivate: () => {
      'worklet';
      cancelAnimation(rot);
      start.value = rot.value;
    },
    onUpdate: (e) => {
      'worklet';
      rot.value = start.value + e.translationX * DRAG;
    },
    onDeactivate: (e) => {
      'worklet';
      // Carry a little momentum from the flick, then settle on the nearest day.
      const fling = Math.max(-160, Math.min(160, e.velocityX * DRAG * 0.2));
      const to = snap(rot.value + fling);
      rot.value = reduce ? to : withTiming(to, { duration: turnMs(to - rot.value), easing: easing.standard });
    },
  });

  const tapDay = useTapGesture({
    [TOUCH_ACTION]: SCROLL_Y,
    maxDeltaX: 10,
    maxDeltaY: 10,
    onActivate: (e) => {
      'worklet';
      const x = e.x - c;
      const y = e.y - c;
      if (Math.hypot(x, y) < c - 90) return; // the centre is a readout, not a target
      const deg = (Math.atan2(y, x) * 180) / Math.PI - rot.value;
      const i = ((Math.round(((((deg + 90) % 360) + 360) % 360 / 360) * N) - 1) % N + N) % N;
      runOnJS(tap)();
      turnTo(rotFor(i));
    },
  });

  const gesture = useCompetingGestures(pan, tapDay);
  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));

  const months = useMemo(() => days.flatMap((d, i) => {
    if (i === 0 || !d.date.endsWith('-01')) return [];
    const a = (angleOf(Math.min(N - 1, i + 14)) * Math.PI) / 180;
    return [{ key: d.date, x: c + Math.cos(a) * (R + 18), y: c + Math.sin(a) * (R + 18), letter: MONTH_LETTER[fromKey(d.date).getMonth()] }];
  }), [days, c, R]);

  const step = (by: number) => {
    tap();
    const i = Math.max(0, Math.min(N - 1, dayAt(rot.value) + by));
    const to = nearest(rot.value, rotFor(i));
    rot.value = reduce ? to : withTiming(to, { duration: turnMs(to - rot.value), easing: easing.standard });
  };
  const backToToday = () => step(N);

  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <GestureDetector gesture={gesture} touchAction="pan-y">
        <View
          style={{ width: size, height: size }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Year ring. Drag sideways to turn, tap a day to select it."
          accessibilityActions={[{ name: 'increment', label: 'Next day' }, { name: 'decrement', label: 'Previous day' }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, turning]}>
            <RingTicks days={days} size={size} />
            {months.map((m) => <MonthLabel key={m.key} x={m.x} y={m.y} letter={m.letter} rot={rot} />)}
          </Animated.View>
          <Svg width={size} height={size} pointerEvents="none" style={{ position: 'absolute' }}>
            <Line x1={c} y1={8} x2={c} y2={84} stroke={colors.textPrimary} strokeWidth={2.5} strokeLinecap="round" />
          </Svg>
          <RingCenter rot={rot} days={days} current={current} />
        </View>
      </GestureDetector>
      <RingHint rot={rot} onBack={backToToday} />
    </View>
  );
}

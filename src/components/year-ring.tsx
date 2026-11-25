import { memo, useMemo, useState } from 'react';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, Easing, runOnJS, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue,
  withSequence, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { tap, Txt } from '@/components/ui';
import { dayShort, fromKey, prettyDate } from '@/lib/dates';
import { colors, fonts, radius, tint } from '@/theme';
import { easing } from '@/theme/motion';

export const RING_DAYS = 365;
export type RingDay = { date: string; planned: number; done: number; perfect: boolean; active: boolean; inStreak: boolean };
export type UpcomingDay = { date: string; planned: number };

const N = RING_DAYS;
const MONTH_LETTER = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
// Web: let the browser keep vertical page scrolling when a swipe starts on the ring. Gesture
// Handler resets the handler's config on every gesture update, which wipes the detector-level
// `touchAction`, so it is passed on the gestures too. The runtime accepts it (it's on Gesture
// Handler's config allow-list); the public config type just doesn't declare it, hence the
// computed key. (A spread isn't allowed here: the worklets Babel plugin rejects it.)
const TOUCH_ACTION: string = 'touchAction';
const SCROLL_Y = Platform.OS === 'web' ? 'pan-y' : undefined;
/** The ring is designed at this size; smaller rings scale every offset with it. */
const BASE = 300;
/** Momentum: a quick flick glides on, then eases out onto a day. */
const glide = Easing.bezier(0.16, 1, 0.3, 1);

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
const turnMs = (deg: number) => { 'worklet'; return Math.min(700, 240 + Math.abs(deg) * 2.2); };

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The ring itself, drawn once per data change and then only rotated by its parent (a transform,
 * never a re-render). The 730 day ticks are merged into one path per colour, so the whole year is
 * a handful of SVG nodes instead of ~800.
 */
const RingTicks = memo(function RingTicks({ days, size }: { days: RingDay[]; size: number }) {
  const paths = useMemo(() => {
    const k = size / BASE;
    const c = size / 2;
    const R = c - 30 * k;
    const w = Math.max(1.2, 1.6 * k);
    const groups = new Map<string, { stroke: string; width: number; d: string[] }>();
    const add = (stroke: string, width: number, seg: string) => {
      const key = `${width}|${stroke}`;
      let g = groups.get(key);
      if (!g) { g = { stroke, width, d: [] }; groups.set(key, g); }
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
      // Completed days reach further out, so a good run reads as a raised band at a glance.
      add(outer, w, seg(cos, sin, R - 30 * k, d.done > 0 ? R + 3 * k : R));
      add(d.inStreak ? colors.accentLight : colors.bgElevated, w, seg(cos, sin, R - 44 * k, R - 36 * k));
      if (i > 0 && d.date.endsWith('-01')) add(colors.borderStrong, 1, seg(cos, sin, R - 50 * k, R + 6 * k));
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
const MonthLabel = memo(function MonthLabel({ x, y, letter, rot, fontSize }: { x: number; y: number; letter: string; rot: SharedValue<number>; fontSize: number }) {
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-rot.value}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - 10, top: y - 10, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }, upright]}>
      <Txt v="caption" allowFontScaling={false} color={colors.textTertiary} style={{ fontSize, lineHeight: fontSize + 4, fontFamily: fonts.semibold }}>{letter}</Txt>
    </Animated.View>
  );
});

/** Follows the day under the marker. Only the small pieces that use it re-render while the ring turns. */
function useDayUnderMarker(rot: SharedValue<number>) {
  const [sel, setSel] = useState(() => dayAt(rot.value));
  useAnimatedReaction(() => dayAt(rot.value), (cur, prev) => { if (cur !== prev) runOnJS(setSel)(cur); });
  return sel;
}

function RingCenter({ rot, days, current, k }: { rot: SharedValue<number>; days: RingDay[]; current: number; k: number }) {
  const sel = useDayUnderMarker(rot);
  const d = days[sel];
  const isToday = sel === N - 1;
  if (!d) return null;
  const big = Math.round(64 * k);
  const mid = Math.round(50 * k);
  return (
    // Confined to the empty middle of the ring; every line stays on one line and shrinks to fit
    // (large system fonts or long dates used to wrap here).
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 2 * k, paddingHorizontal: 80 * k }}>
      {isToday ? (
        <>
          <Txt v="hudXL" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} allowFontScaling={false} style={{ fontSize: big, lineHeight: big * 1.1 }}>{current}</Txt>
          <Txt v="hudS" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} allowFontScaling={false} color={colors.textSecondary} style={{ letterSpacing: 2, fontSize: k < 0.85 ? 10 : 11 }}>DAY STREAK</Txt>
        </>
      ) : (
        <>
          <Txt v="hudXL" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} allowFontScaling={false} style={{ fontSize: mid, lineHeight: mid * 1.12 }}>{d.planned ? `${Math.min(d.done, d.planned)}/${d.planned}` : d.done}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {d.perfect && <Icon name="check" size={11} color={colors.success} strokeWidth={2.6} />}
            <Txt v="hudS" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} allowFontScaling={false} color={d.perfect ? colors.success : colors.textSecondary} style={{ letterSpacing: 2, fontSize: k < 0.85 ? 10 : 11 }}>
              {d.perfect ? 'PERFECT DAY' : d.planned ? 'HABITS DONE' : d.done ? 'BONUS DAY' : 'REST DAY'}
            </Txt>
          </View>
        </>
      )}
      <Txt v="bodyS" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.1} color={colors.textSecondary} style={{ fontSize: k < 0.85 ? 12 : 14, lineHeight: k < 0.85 ? 16 : 20 }}>
        {isToday ? `Today, ${prettyDate(d.date).split(', ')[1]}` : prettyDate(d.date)}
      </Txt>
    </View>
  );
}

function RingHint({ rot, onBack }: { rot: SharedValue<number>; onBack: () => void }) {
  const [isToday, setIsToday] = useState(true);
  useAnimatedReaction(() => dayAt(rot.value) === N - 1, (cur, prev) => { if (cur !== prev) runOnJS(setIsToday)(cur); });
  return isToday
    ? <Txt v="caption" color={colors.textTertiary}>Swipe to turn · tap a day</Txt>
    : (
      <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, minHeight: 28, borderRadius: radius.pill, backgroundColor: colors.bgElevated }}>
        <Icon name="chevR" size={12} color={colors.textPrimary} />
        <Txt v="caption" color={colors.textPrimary}>Back to today</Txt>
      </Pressable>
    );
}

type Cell = { date: string; index: number | null; planned: number; done: number; perfect: boolean; future: boolean };

/**
 * A week around today under the compact wheel: done, partly done, missed, rest and upcoming days at
 * a glance. Tapping a past day turns the wheel to it; the day under the marker is highlighted.
 */
function WeekStrip({ cells, rot, onPick }: { cells: Cell[]; rot: SharedValue<number>; onPick: (i: number) => void }) {
  const sel = useDayUnderMarker(rot);
  return (
    <View style={{ flexDirection: 'row', alignSelf: 'stretch', gap: 4 }}>
      {cells.map((c) => {
        const on = c.index !== null && c.index === sel;
        const isToday = c.index === N - 1;
        const missed = !c.future && !isToday && c.planned > 0 && c.done === 0;
        const partial = !c.perfect && c.done > 0;
        const state = c.future ? (c.planned ? `${c.planned} planned` : 'rest day') : c.perfect ? 'all done' : partial ? `${c.done} of ${c.planned} done` : missed ? 'missed' : c.planned ? 'not done yet' : 'rest day';
        return (
          <Pressable key={c.date} disabled={c.index === null} onPress={() => { if (c.index !== null) onPick(c.index); }}
            accessibilityRole="button" accessibilityState={{ selected: on, disabled: c.index === null }} accessibilityLabel={`${prettyDate(c.date)}: ${state}`}
            style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 5, paddingVertical: 7, borderRadius: radius.lg, backgroundColor: on ? colors.bgRaised : 'transparent', transform: [{ scale: on ? 1.04 : 1 }] }}>
            <Txt v="caption" allowFontScaling={false} color={isToday ? colors.textPrimary : colors.textTertiary} style={{ fontSize: 11, fontFamily: isToday ? fonts.bold : fonts.medium }}>
              {isToday ? 'Today' : dayShort(c.date).slice(0, 1)}
            </Txt>
            <View style={{
              width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
              backgroundColor: c.perfect ? colors.accent : partial ? tint('#FFFFFF', 0.16) : 'transparent',
              borderWidth: c.perfect ? 0 : 1.5,
              borderStyle: c.future ? 'dashed' : 'solid',
              borderColor: partial ? colors.accentLight : isToday ? colors.textSecondary : missed ? colors.borderStrong : c.future && c.planned ? colors.textTertiary : colors.bgRaised,
            }}>
              {c.perfect
                ? <Icon name="check" size={14} color={colors.textOnAccent} strokeWidth={2.8} />
                : <Txt v="caption" allowFontScaling={false} color={c.future ? colors.textTertiary : colors.textSecondary} style={{ fontSize: 11, fontFamily: fonts.semibold }}>{fromKey(c.date).getDate()}</Txt>}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The year as a ring. Drag sideways to turn it (with momentum and a soft snap to the nearest
 * day), tap a day to bring it to the marker. Everything that moves runs on the UI thread, so the
 * ring keeps up with the finger even while the JS thread is busy, and vertical drags fall through
 * to the page scroll.
 *
 * `size` sets the diameter (it defaults to fill the width up to 340). `upcoming` adds a week strip
 * under the ring with the next few scheduled days — used by the compact wheel on Home.
 */
export function YearRing({ days, current, size: wanted, upcoming }: { days: RingDay[]; current: number; size?: number; upcoming?: UpcomingDay[] }) {
  const { width } = useWindowDimensions();
  const size = Math.round(wanted ?? Math.min(width - 72, 340));
  const k = size / BASE;
  const c = size / 2;
  const R = c - 30 * k;
  const reduce = useReducedMotion();
  const rot = useSharedValue(0);
  const start = useSharedValue(0);
  const pulse = useSharedValue(1);
  /** Drag sensitivity: smaller rings turn a little faster per point, so a swipe covers the same days. */
  const drag = 0.6 / Math.max(0.7, k);

  /** Ease to a rotation; a light haptic tick when it lands on a day. */
  const settle = (to: number, ms: number, ease = easing.standard) => {
    'worklet';
    rot.set(reduce ? to : withTiming(to, { duration: ms, easing: ease }, (finished) => { if (finished) runOnJS(tap)(); }));
  };

  // The lens over the selected day gives a soft "click" each time a new day reaches the marker.
  useAnimatedReaction(() => dayAt(rot.value), (cur, prev) => {
    if (prev === null || cur === prev || reduce) return;
    pulse.set(withSequence(withTiming(1.18, { duration: 70 }), withTiming(1, { duration: 160, easing: easing.enter })));
  });
  const lens = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  const pan = usePanGesture({
    [TOUCH_ACTION]: SCROLL_Y,
    activeOffsetX: [-8, 8],
    failOffsetY: [-12, 12],
    onActivate: () => {
      'worklet';
      cancelAnimation(rot);
      start.set(rot.value);
    },
    onUpdate: (e) => {
      'worklet';
      rot.set(start.value + e.translationX * drag);
    },
    onDeactivate: (e) => {
      'worklet';
      // Carry the flick's momentum (more for faster flicks), then glide onto the nearest day.
      const fling = Math.max(-180, Math.min(180, e.velocityX * drag * 0.22));
      const to = snap(rot.value + fling);
      settle(to, turnMs(to - rot.value) + Math.min(250, Math.abs(fling) * 1.5), glide);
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
      if (Math.hypot(x, y) < R - 60 * k) return; // the centre is a readout, not a target
      const deg = (Math.atan2(y, x) * 180) / Math.PI - rot.value;
      const i = ((Math.round(((((deg + 90) % 360) + 360) % 360 / 360) * N) - 1) % N + N) % N;
      const to = nearest(rot.value, rotFor(i));
      cancelAnimation(rot);
      settle(to, turnMs(to - rot.value));
    },
  });

  const gesture = useCompetingGestures(pan, tapDay);
  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));

  const months = useMemo(() => days.flatMap((d, i) => {
    if (i === 0 || !d.date.endsWith('-01')) return [];
    const a = (angleOf(Math.min(N - 1, i + 14)) * Math.PI) / 180;
    return [{ key: d.date, x: c + Math.cos(a) * (R + 18 * k), y: c + Math.sin(a) * (R + 18 * k), letter: MONTH_LETTER[fromKey(d.date).getMonth()] }];
  }), [days, c, R, k]);

  /** Turn to day i from JS (week strip, accessibility, back to today). */
  const goTo = (i: number) => {
    tap();
    const to = nearest(rot.value, rotFor(Math.max(0, Math.min(N - 1, i))));
    cancelAnimation(rot);
    rot.set(reduce ? to : withTiming(to, { duration: turnMs(to - rot.value), easing: easing.standard }));
  };
  const step = (by: number) => goTo(dayAt(rot.value) + by);
  const backToToday = () => goTo(N - 1);

  const cells = useMemo<Cell[] | null>(() => {
    if (!upcoming) return null;
    const past = days.slice(-(7 - upcoming.length)).map((d, j, arr) => ({ date: d.date, index: N - arr.length + j, planned: d.planned, done: d.done, perfect: d.perfect, future: false }));
    return [...past, ...upcoming.map((u) => ({ date: u.date, index: null, planned: u.planned, done: 0, perfect: false, future: true }))];
  }, [days, upcoming]);

  // The selected day sits in a small lens just under the marker line.
  const lensW = Math.max(10, 12 * k);
  const lensH = 38 * k;
  const ringTop = c - R;

  return (
    <View style={{ alignItems: 'center', gap: 10, alignSelf: 'stretch' }}>
      <GestureDetector gesture={gesture} touchAction="pan-y">
        <View
          style={{ width: size, height: size }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`Streak wheel, ${current}-day streak. Swipe sideways to turn, tap a day to select it.`}
          accessibilityActions={[{ name: 'increment', label: 'Next day' }, { name: 'decrement', label: 'Previous day' }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, turning]}>
            <RingTicks days={days} size={size} />
            {months.map((m) => <MonthLabel key={m.key} x={m.x} y={m.y} letter={m.letter} rot={rot} fontSize={Math.max(10, Math.round(12 * k))} />)}
          </Animated.View>
          <Animated.View pointerEvents="none" style={[{
            position: 'absolute', left: c - lensW / 2, top: ringTop - 4 * k, width: lensW, height: lensH,
            borderRadius: lensW / 2, borderWidth: 1.5, borderColor: colors.textPrimary, backgroundColor: tint('#FFFFFF', 0.1),
          }, lens]} />
          <Svg width={size} height={size} pointerEvents="none" style={{ position: 'absolute' }}>
            <Line x1={c} y1={Math.max(2, ringTop - 22 * k)} x2={c} y2={ringTop - 8 * k} stroke={colors.textPrimary} strokeWidth={2.5} strokeLinecap="round" />
          </Svg>
          <RingCenter rot={rot} days={days} current={current} k={k} />
        </View>
      </GestureDetector>
      {cells && <WeekStrip cells={cells} rot={rot} onPick={goTo} />}
      <RingHint rot={rot} onBack={backToToday} />
    </View>
  );
}

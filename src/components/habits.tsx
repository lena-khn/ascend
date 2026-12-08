import { router } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { Burst, useOnTurnOn } from '@/components/motion';
import { IconTile, success, tap, Txt } from '@/components/ui';
import { addDays, dateKey, fromKey } from '@/lib/dates';
import { doneInWeek, isFlexible, MILESTONE_SHORT, MILESTONES, scheduleLabel, statuses, streakOf, target, weekStart, type DayStatus, type HabitHistory } from '@/lib/habits';
import { isDone, useApp, type Habit } from '@/store/app';
import { colors, radius, tint } from '@/theme';
import { duration, easing } from '@/theme/motion';

/**
 * One habit's history, subscribed slice by slice, so a card or grid re-renders only when *its*
 * habit (or a whole-app pause/recovery) changes, not on every store update.
 */
export function useHabitHistory(id: string): HabitHistory {
  const done = useApp((s) => s.completions[id]);
  const skipped = useApp((s) => s.skipped[id]);
  const frozen = useApp((s) => s.frozen[id]);
  const paused = useApp((s) => s.paused);
  const recovered = useApp((s) => s.recovered);
  return useMemo(() => ({
    completions: done ? { [id]: done } : {},
    skipped: skipped ? { [id]: skipped } : {},
    frozen: frozen ? { [id]: frozen } : {},
    paused,
    recovered,
  }), [id, done, skipped, frozen, paused, recovered]);
}

export const habitColor = (h: Pick<Habit, 'color'>) => h.color ?? '#F2F2F2';
const ICE = '#9CD3F0';

/** One colour per status. Missed is a soft red tint (clear, never loud); rest days are near-invisible. */
export function statusFill(st: DayStatus, color: string) {
  switch (st) {
    case 'done': return color;
    case 'frozen': return tint(ICE, 0.75);
    case 'missed': return tint(colors.danger, 0.32);
    case 'pending': return tint(color, 0.22);
    case 'rest':
    case 'skipped':
    case 'paused': return 'rgba(255,255,255,0.06)';
    case 'inactive': return 'rgba(255,255,255,0.025)';
    default: return 'transparent';
  }
}

export const STATUS_LABEL: Record<DayStatus, string> = {
  done: 'Done', frozen: 'Streak freeze', missed: 'Missed', pending: 'Today', rest: 'Rest day', skipped: 'Skipped', paused: 'Paused', future: '', inactive: '',
};

/**
 * Dot-grid heatmap: one column per week (Mon at the top), today in the last column.
 * Fills the available width unless `weeks` is given.
 */
export const Heatmap = memo(function Heatmap({ habit, weeks, cell = 10, gap = 3 }: { habit: Habit; weeks?: number; cell?: number; gap?: number }) {
  const hist = useHabitHistory(habit.id);
  const [w, setW] = useState(0);
  const cols = weeks ?? Math.max(1, Math.floor((w + gap) / (cell + gap)));
  const today = dateKey();
  const color = habitColor(habit);
  const width = cols * (cell + gap) - gap;
  const height = 7 * (cell + gap) - gap;
  const rects = useMemo(() => {
    const first = addDays(weekStart(today), -7 * (cols - 1));
    const days = Array.from({ length: cols * 7 }, (_, i) => addDays(first, i));
    const st = statuses(habit, hist, days, today);
    return days.map((d, i) => {
      if (st[i] === 'future') return null;
      const x = Math.floor(i / 7) * (cell + gap);
      const y = (i % 7) * (cell + gap);
      return <Rect key={d} x={x} y={y} width={cell} height={cell} rx={cell * 0.3} fill={statusFill(st[i], color)} stroke={d === today ? color : undefined} strokeWidth={d === today ? 1 : 0} />;
    });
  }, [habit, hist, cols, today, cell, gap, color]);
  return (
    <View onLayout={weeks ? undefined : (e) => { const nw = e.nativeEvent.layout.width; setW((old) => (Math.abs(old - nw) < 1 ? old : nw)); }} style={{ height }} accessibilityLabel={`${habit.title} history, last ${cols} weeks`}>
      {(weeks || w > 0) && <Svg width={width} height={height}>{rects}</Svg>}
    </View>
  );
});

export function Legend({ color }: { color: string }) {
  const items: [DayStatus, string][] = [['done', 'Done'], ['frozen', 'Freeze'], ['missed', 'Missed'], ['rest', 'Rest / paused']];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {items.map(([k, l]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: statusFill(k, color) }} />
          <Txt v="caption" color={colors.textTertiary}>{l}</Txt>
        </View>
      ))}
    </View>
  );
}

/** The big satisfying check button. Pops on completion (skipped with reduce motion). */
export function CheckButton({ done, doneAt, color, onPress, label, count, disabled, late }: { done: boolean; doneAt?: number; color: string; onPress: () => void; label: string; count?: string; disabled?: boolean; late?: boolean }) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  // Pop only when it's actually ticked, not when an already-done card mounts or re-renders.
  const pop = useCallback(() => {
    if (!reduce) scale.set(withSequence(withTiming(1.16, { duration: duration.fast, easing: easing.enter }), withTiming(1, { duration: duration.base, easing: easing.standard })));
  }, [reduce, scale]);
  useOnTurnOn(done, doneAt, pop);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done, disabled }} accessibilityLabel={label} hitSlop={6} disabled={disabled} onPress={onPress}>
      <Burst fire={done} at={doneAt} color={color} size={44} />
      {/* A ring that fills white when done: the same primary as every button. Not done = an empty
          ring (a faint tick would read as "already done"). */}
      <Animated.View style={[{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? colors.accent : 'transparent', borderWidth: done ? 0 : 1.5, borderColor: late ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.34)', borderStyle: late ? 'dashed' : 'solid', opacity: disabled ? 0.35 : 1 }, st]}>
        {count && !done ? <Txt v="hudS" color={colors.textSecondary} style={{ letterSpacing: 0, fontSize: 10 }}>{count}</Txt> : done ? <Icon name="check" size={20} color={colors.textOnAccent} strokeWidth={2.8} /> : null}
      </Animated.View>
    </Pressable>
  );
}

/**
 * The habit card: icon, name, reason, streak, a one-tap check and the dot-grid history underneath.
 * Tap the check to record. Tap the card for history. Hold it to add a note or set the time.
 */
export const HabitCard = memo(function HabitCard({ habit, date: dateProp, compact }: { habit: Habit; date?: string; compact?: boolean }) {
  const hist = useHabitHistory(habit.id);
  const log = useApp((x) => x.habitLogs[`${habit.id}:${dateProp ?? dateKey()}`]);
  const toggleHabit = useApp((x) => x.toggleHabit);
  const today = dateKey();
  const date = dateProp ?? today;
  const color = habitColor(habit);
  const done = isDone(hist, habit.id, date);
  const flex = isFlexible(habit);
  const k = useMemo(() => streakOf(habit, hist, today), [habit, hist, today]);
  const week = flex ? doneInWeek(habit, hist, date) : 0;
  const canLate = date === addDays(today, -1);
  const editable = date === today || canLate;
  const st = statuses(habit, hist, [date], today)[0];
  const recordable = editable && !done && st !== 'paused' && st !== 'inactive';
  const sub = habit.why || habit.cue || scheduleLabel(habit);

  const onCheck = () => {
    if (done) { tap(); router.push(`/habit/log?id=${habit.id}&date=${date}` as never); return; }
    success();
    toggleHabit(habit.id, date);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${habit.title}, ${done ? 'done' : 'not done'}, ${k.count} ${k.unit} streak`}
      onPress={() => { tap(); router.push(`/habit/${habit.id}`); }}
      onLongPress={() => { tap(); router.push(`/habit/log?id=${habit.id}&date=${date}` as never); }}
      style={({ pressed }) => [{ borderRadius: radius.xxl, padding: 14, gap: 12, backgroundColor: done ? tint(color, 0.07) : colors.glassCard, borderWidth: 1, borderColor: done ? tint(color, 0.35) : colors.glassBorder, opacity: pressed ? 0.92 : 1 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconTile icon={habit.icon} color={color} size={42} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="headingS" numberOfLines={1}>{habit.kind === 'break' ? `Avoid: ${habit.title}` : habit.title}</Txt>
          <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{sub}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Icon name="flame" size={12} color={k.count > 0 ? color : colors.textTertiary} filled={k.count > 0} />
              <Txt v="caption" color={k.count > 0 ? colors.textSecondary : colors.textTertiary}>{k.count} {k.unit}{k.count === 1 ? '' : 's'}</Txt>
            </View>
            {flex && <Txt v="caption" color={colors.textTertiary}>{week}/{target(habit)} this week</Txt>}
            {log?.note && <Icon name="note" size={12} color={colors.textTertiary} />}
            {done && log && <Txt v="caption" color={colors.textTertiary}>{log.late ? 'Logged late · ' : ''}{new Date(log.at).toTimeString().slice(0, 5)}</Txt>}
            {!done && st === 'missed' && <Txt v="caption" color={tint(colors.danger, 0.9)}>Missed</Txt>}
          </View>
        </View>
        <CheckButton done={done} doneAt={log?.loggedAt} color={color} onPress={onCheck} label={`${done ? 'Edit' : canLate ? 'Log late' : 'Complete'} ${habit.title}`} count={flex ? `${week}/${target(habit)}` : undefined} disabled={!done && !recordable} late={canLate && !done} />
      </View>
      {!compact && <Heatmap habit={habit} />}
    </Pressable>
  );
});

/** Month calendar of one habit: done, frozen, missed and rest days at a glance. */
export function MonthCalendar({ habit, month, onPressDay }: { habit: Habit; month: string; onPressDay?: (d: string) => void }) {
  const s = useApp();
  const first = month.slice(0, 8) + '01';
  const start = weekStart(first);
  const m = fromKey(first).getMonth();
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const rows = days.filter((_, i) => i < 35 || fromKey(days[35]).getMonth() === m);
  const st = statuses(habit, s, rows);
  const color = habitColor(habit);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Txt key={i} v="caption" color={colors.textTertiary} center style={{ flex: 1 }}>{d}</Txt>)}
      </View>
      {Array.from({ length: rows.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 6 }}>
          {rows.slice(r * 7, r * 7 + 7).map((d, i) => {
            const x = st[r * 7 + i];
            const inMonth = fromKey(d).getMonth() === m;
            const isToday = d === dateKey();
            return (
              <Pressable key={d} disabled={!onPressDay || !inMonth} onPress={() => onPressDay?.(d)} accessibilityLabel={`${d}: ${STATUS_LABEL[x] || 'upcoming'}`}
                style={{ flex: 1, aspectRatio: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: inMonth ? statusFill(x, color) : 'transparent', borderWidth: isToday ? 1.5 : 0, borderColor: color, opacity: inMonth ? 1 : 0.25 }}>
                {x === 'frozen' && inMonth ? <Icon name="snow" size={12} color={colors.bgBase} /> : <Txt v="caption" color={x === 'done' && inMonth ? colors.textOnAccent : colors.textSecondary}>{fromKey(d).getDate()}</Txt>}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Simple bar chart of completion % (null = no data yet). */
export function TrendBars({ values, color, labels }: { values: (number | null)[]; color: string; labels?: string[] }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 84 }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
            <View style={{ height: v === null ? 3 : `${Math.max(4, v)}%`, borderRadius: 4, backgroundColor: v === null ? colors.bgRaised : i === values.length - 1 ? color : tint(color, 0.45) }} />
          </View>
        ))}
      </View>
      {labels && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {labels.map((l, i) => <Txt key={i} v="caption" color={colors.textTertiary}>{l}</Txt>)}
        </View>
      )}
    </View>
  );
}

/** Milestone badges 3 → 365, lit up to the best-ever streak. */
export function MilestoneTrack({ best, current, color }: { best: number; current: number; color: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {MILESTONES.map((m) => {
        const got = best >= m;
        const now = current >= m;
        return (
          <View key={m} style={{ alignItems: 'center', gap: 4, width: 32 }} accessibilityLabel={`${m} days ${got ? 'reached' : 'not yet'}`}>
            <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: now ? color : got ? tint(color, 0.25) : colors.bgElevated, borderWidth: 1, borderColor: got ? color : colors.borderStrong }}>
              <Txt v="hudS" color={now ? colors.textOnAccent : got ? color : colors.textTertiary} style={{ letterSpacing: 0, fontSize: 10 }}>{m}</Txt>
            </View>
            <Txt v="caption" color={got ? colors.textSecondary : colors.textTertiary} center style={{ fontSize: 9 }} numberOfLines={1}>{MILESTONE_SHORT[m]}</Txt>
          </View>
        );
      })}
    </View>
  );
}

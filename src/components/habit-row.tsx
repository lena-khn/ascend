import { router } from 'expo-router';
import { memo, useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { CheckButton, habitColor, useHabitHistory } from '@/components/habits';
import { Icon } from '@/components/icon';
import { XpFloat } from '@/components/motion';
import { IconTile, success, tap, Txt } from '@/components/ui';
import { addDays, dateKey } from '@/lib/dates';
import { markOnce } from '@/lib/journey-metrics';
import { doneInWeek, isArchived, isFlexible, isPausedNow, scheduleLabel, statusOn, statuses, streakOf, target } from '@/lib/habits';
import { habitXpNow, isDone, useApp, type Habit } from '@/store/app';
import { colors, radius, tint } from '@/theme';
import { track } from '@/lib/telemetry';

type S = ReturnType<typeof useApp.getState>;

/**
 * Every live habit sorted into what it means on `date`. The one grouping used by Home and the
 * habit tracker, so both always show the same habits in the same state.
 */
export function groupHabits(s: Pick<S, 'habits' | 'completions' | 'skipped' | 'frozen' | 'paused' | 'recovered'>, date = dateKey()) {
  const today = dateKey();
  const byTime = (a: Habit, b: Habit) => (a.order ?? 99) - (b.order ?? 99) || a.time.localeCompare(b.time);
  const live = s.habits.filter((h) => !isArchived(h)).sort(byTime);
  const st = (h: Habit) => statusOn(h, s, date, today);
  const fixed = live.filter((h) => !isFlexible(h));
  return {
    /** Scheduled on this day and not done yet. */
    open: fixed.filter((h) => st(h) === 'pending'),
    missed: fixed.filter((h) => st(h) === 'missed' || st(h) === 'frozen'),
    /** "N times a week" habits that still need doing this week (only meaningful for today). */
    weekly: date === today ? live.filter((h) => isFlexible(h) && !isPausedNow(h) && !isDone(s, h.id, date) && doneInWeek(h, s, date) < target(h)) : [],
    done: live.filter((h) => isDone(s, h.id, date)),
    rest: fixed.filter((h) => st(h) === 'rest' || st(h) === 'skipped'),
    paused: live.filter((h) => isPausedNow(h)),
    archived: s.habits.filter((h) => isArchived(h)),
  };
}

/**
 * One habit, one line. The circle is the whole interaction:
 *   tap  → done (with a pop, a vibration and the XP toast),
 *   tap again today → undone straight away (XP taken back, recorded in your corrections),
 *   yesterday → log it late once; anything older is locked.
 * Tap the name for its streak, calendar and history; hold it to add a note or change the time.
 */
export const HabitRow = memo(function HabitRow({ habit, date: dateProp, subtle }: { habit: Habit; date?: string; subtle?: boolean }) {
  const hist = useHabitHistory(habit.id);
  const log = useApp((x) => x.habitLogs[`${habit.id}:${dateProp ?? dateKey()}`]);
  const toggleHabit = useApp((x) => x.toggleHabit);
  const undoHabit = useApp((x) => x.undoHabit);
  const today = dateKey();
  const date = dateProp ?? today;
  // The habit's own colour marks only its icon; every action and state uses the one ASCEND accent.
  const color = habitColor(habit);
  const act = colors.steel;
  const done = isDone(hist, habit.id, date);
  const flex = isFlexible(habit);
  const k = useMemo(() => streakOf(habit, hist, today), [habit, hist, today]);
  const week = flex ? doneInWeek(habit, hist, date) : 0;
  const isToday = date === today;
  const late = date === addDays(today, -1);
  const st = statuses(habit, hist, [date], today)[0];
  const canRecord = (isToday || late) && !done && st !== 'paused' && st !== 'inactive';
  const fromPlan = !!habit.mission;
  // The reward is shown before the tap (only what it would really pay now), and rises from the button after.
  const reward = useApp((x) => (isToday && !done && canRecord ? habitXpNow(x, habit) : 0));

  const onCheck = () => {
    if (done && isToday) { tap(); undoHabit(habit.id); track('habit_undo'); return; }
    if (done) { tap(); router.push(`/habit/log?id=${habit.id}&date=${date}` as never); return; } // yesterday: view / edit only
    if (!canRecord) return;
    success();
    const first = Object.values(useApp.getState().completions).every((l) => l.length === 0);
    toggleHabit(habit.id, date);
    track('habit_complete', { late: !isToday, mission: !!habit.mission, flexible: flex });
    if (first) track('first_action', { kind: habit.mission ? 'mission' : 'habit' });
    if (habit.mission) markOnce('firstMissionAt');
  };

  const meta = [
    flex ? `${week}/${target(habit)} this week` : done && log ? `Done ${new Date(log.at).toTimeString().slice(0, 5)}${log.late ? ' · logged late' : ''}` : st === 'missed' ? 'Missed' : late && !done ? 'Not logged · tap to log late' : habit.time || scheduleLabel(habit),
    fromPlan ? 'From your plan' : null,
  ].filter(Boolean).join(' · ');

  const actionLabel = done ? (isToday ? `Undo ${habit.title}` : `View ${habit.title}`) : late ? `Log ${habit.title} for yesterday` : `Complete ${habit.title}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${habit.title}. ${done ? 'Done' : 'Not done'}. ${k.count} ${k.unit} streak. Opens history.`}
      onPress={() => { tap(); router.push(`/habit/${habit.id}`); }}
      onLongPress={() => { tap(); router.push(`/habit/log?id=${habit.id}&date=${date}` as never); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.xl, backgroundColor: done ? tint(act, 0.05) : colors.glassCard, borderWidth: 1, borderColor: done ? tint(act, 0.22) : colors.glassBorder, opacity: pressed ? 0.9 : subtle && done ? 0.8 : 1 })}>
      <IconTile icon={habit.icon} color={color} size={38} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v="bodyMStrong" numberOfLines={1} color={done ? colors.textSecondary : colors.textPrimary}>{habit.kind === 'break' ? `Avoid: ${habit.title}` : habit.title}</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 0 }}>
            <Icon name="flame" size={12} color={k.count > 0 ? act : colors.textTertiary} filled={k.count > 0} />
            <Txt v="caption" color={k.count > 0 ? colors.textSecondary : colors.textTertiary}>{k.count}{k.unit === 'week' ? 'w' : 'd'}</Txt>
          </View>
          <Txt v="caption" numberOfLines={1} color={st === 'missed' && !done ? tint(colors.danger, 0.9) : colors.textTertiary} style={{ flexShrink: 1 }}>{meta}</Txt>
        </View>
      </View>
      {reward > 0 && (
        <View style={{ flexShrink: 0, paddingHorizontal: 7, height: 22, borderRadius: 11, justifyContent: 'center', backgroundColor: tint(act, 0.12) }}>
          <Txt v="caption" allowFontScaling={false} color={act} style={{ fontVariant: ['tabular-nums'] }}>+{reward} XP</Txt>
        </View>
      )}
      <View style={{ position: 'relative' }}>
        <CheckButton done={done} doneAt={log?.loggedAt} color={act} onPress={onCheck} label={reward > 0 ? `${actionLabel}, earns ${reward} XP` : actionLabel} count={flex && !done ? `${week}/${target(habit)}` : undefined} disabled={!done && !canRecord} late={late && !done} />
        <XpFloat fire={done} at={log?.loggedAt} amount={log?.xp ?? 0} color={act} />
      </View>
    </Pressable>
  );
});

/** Small header for a group of rows: title, count and an optional hint. */
export function GroupTitle({ title, count, hint }: { title: string; count?: number; hint?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        <Txt v="headingS" numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Txt>
        {count !== undefined && (
          <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
            <Txt v="caption" allowFontScaling={false} color={colors.textSecondary}>{count}</Txt>
          </View>
        )}
      </View>
      {hint && <Txt v="caption" color={colors.textTertiary} numberOfLines={1} style={{ flexShrink: 1 }}>{hint}</Txt>}
    </View>
  );
}

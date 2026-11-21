import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { IconTile, Pill, success, tap, Txt } from '@/components/ui';
import { XP } from '@/lib/xp';
import { dateKey } from '@/lib/dates';
import type { Habit, Task, TaskCategory } from '@/store/app';
import { colors, pillarColors, radius, tint } from '@/theme';
import { duration, easing } from '@/theme/motion';

function CheckCircle({ done, color, missed }: { done: boolean; color: string; missed?: boolean }) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (done && !reduce) scale.value = withSequence(withTiming(1.18, { duration: duration.fast, easing: easing.enter }), withTiming(1, { duration: duration.base, easing: easing.standard }));
  }, [done, reduce, scale]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  if (missed && !done) {
    return (
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: tint(colors.danger, 0.16), alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="refresh" size={15} color={colors.danger} strokeWidth={2.4} />
      </View>
    );
  }
  return (
    <Animated.View style={[{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? color : 'transparent', borderWidth: done ? 0 : 2, borderColor: colors.borderStrong }, st]}>
      {done && <Icon name="check" size={16} color={colors.textOnAccent} strokeWidth={3} />}
    </Animated.View>
  );
}

export function HabitRow({ habit, done, onToggle, missed, meta }: { habit: Habit; done: boolean; onToggle: () => void; missed?: boolean; meta?: string }) {
  const color = pillarColors[habit.pillar];
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={habit.title}
      onPress={() => { if (done) { tap(); return; } success(); onToggle(); }}
      onLongPress={() => router.push(done ? `/correct?kind=habit&id=${habit.id}` : `/habit/${habit.id}`)}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: done ? tint(color, 0.45) : colors.borderSubtle, opacity: pressed ? 0.9 : 1 }]}>
      <IconTile icon={habit.icon} color={color} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="bodyMStrong" color={done ? colors.textSecondary : colors.textPrimary} style={done && { textDecorationLine: 'line-through' }}>{habit.kind === 'break' ? `Avoid: ${habit.title}` : habit.title}</Txt>
        <Txt v="bodyS" color={missed && !done ? colors.danger : colors.textTertiary}>{meta ?? `${habit.time}${habit.private ? ' · private' : ''}`}</Txt>
      </View>
      <Pill label={`+${XP.habit[habit.difficulty]} XP`} color={done ? color : colors.textSecondary} bg={done ? tint(color, 0.16) : colors.bgElevated} />
      <CheckCircle done={done} color={color} missed={missed} />
    </Pressable>
  );
}

const PRIORITY = { high: colors.danger, normal: colors.accentLight, low: colors.textTertiary } as const;

export const TASK_CATEGORIES: { id: TaskCategory; label: string }[] = [
  { id: 'personal', label: 'Personal' },
  { id: 'work', label: 'Work' },
  { id: 'school', label: 'School' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'appointment', label: 'Appointment' },
  { id: 'errand', label: 'Errand' },
];
const catLabel = (c?: TaskCategory) => TASK_CATEGORIES.find((x) => x.id === c)?.label;

export function TaskRow({ task, onToggle, onLongPress }: { task: Task; onToggle: () => void; onLongPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: task.done }}
      accessibilityLabel={task.title}
      onPress={() => { if (task.done) { tap(); return; } success(); onToggle(); }}
      onLongPress={task.done ? () => router.push(`/correct?kind=task&id=${task.id}`) : onLongPress ?? (() => router.push(`/task/${task.id}` as never))}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.lg, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle }}>
      <CheckCircle done={task.done} color={colors.accent} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="bodyMStrong" color={task.done ? colors.textSecondary : colors.textPrimary} style={task.done && { textDecorationLine: 'line-through' }}>{task.title}</Txt>
        <Txt v="bodyS" color={colors.textTertiary}>{[!task.done && task.date < dateKey() ? (task.movedTo ? 'Moved' : 'Missed') : null, task.time, catLabel(task.category), task.priority === 'high' ? 'Priority' : null, task.goalId ? 'Goal' : null, task.subtasks?.length ? `${task.subtasks.filter((x) => x.done).length}/${task.subtasks.length} steps` : null, task.done && task.doneAt ? `Done ${new Date(task.doneAt).toTimeString().slice(0, 5)}` : null, task.done && task.goalId && task.xpAwarded === 0 ? 'No XP (see why in XP history)' : null].filter(Boolean).join(' · ') || 'Anytime'}</Txt>
      </View>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: PRIORITY[task.priority] }} />
    </Pressable>
  );
}

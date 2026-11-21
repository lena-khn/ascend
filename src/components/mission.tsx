import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { IconTile, Pill, tap, Txt } from '@/components/ui';
import { missionInfo } from '@/data/missions';
import { missionKind } from '@/data/paths';
import { XP } from '@/lib/xp';
import type { Habit } from '@/store/app';
import { colors, fonts, glow, radius } from '@/theme';

const DIFF = { easy: 'EASY', medium: 'MEDIUM', hard: 'HARD' } as const;

/** Where a mission's activity lives, when it has its own screen. */
export function missionTarget(h: Habit): string | null {
  if (h.mission === 'workout') return '/workout';
  if (h.mission === 'read') return '/reading';
  if (h.mission === 'focus' || h.mission === 'study') return '/timer?mode=focus';
  if (h.mission === 'breathe') return '/timer?mode=breathing';
  return null;
}

/**
 * A mission on Today's list: title, one-line why, time, difficulty, XP and START.
 * Completed missions are locked and show their completion time.
 */
export function MissionCard({ habit, done, at, highlight, onMove }: { habit: Habit; done: boolean; at?: number; highlight?: boolean; onMove?: (dir: -1 | 1) => void }) {
  const info = missionInfo(habit.mission);
  const title = habit.useShort && info ? info.short.title : habit.title;
  const minutes = habit.useShort && info ? info.short.minutes : habit.minutes;
  const time = at ? new Date(at).toTimeString().slice(0, 5) : '';
  const open = () => { tap(); router.push(`/mission/${habit.id}` as never); };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${done ? ', completed' : ''}`}
      onPress={open}
      style={[{ padding: 14, gap: 10, borderRadius: radius.xl, backgroundColor: done ? 'transparent' : colors.glassCard, borderWidth: 1, borderColor: highlight ? colors.accent : colors.glassBorder }, highlight && !done && glow]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconTile icon={habit.icon} color={done ? colors.textTertiary : colors.accentLight} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="caption" color={done ? colors.textTertiary : colors.accentLight}>{missionKind(habit).toUpperCase()}</Txt>
          <Txt v="headingS" color={done ? colors.textTertiary : colors.textPrimary}>{title}</Txt>
          <Txt v="bodyS" color={colors.textTertiary} numberOfLines={2}>{done ? `Completed ${time}` : info?.why ?? habit.detail ?? habit.time}</Txt>
        </View>
        {onMove ? (
          <View style={{ gap: 4 }}>
            <Pressable hitSlop={6} accessibilityLabel="Move up" onPress={() => onMove(-1)}><Icon name="chevD" size={18} color={colors.textSecondary} /></Pressable>
            <Pressable hitSlop={6} accessibilityLabel="Move down" onPress={() => onMove(1)} style={{ transform: [{ rotate: '180deg' }] }}><Icon name="chevD" size={18} color={colors.textSecondary} /></Pressable>
          </View>
        ) : done ? (
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={16} color={colors.textOnAccent} strokeWidth={3} /></View>
        ) : (
          <View style={{ paddingHorizontal: 14, height: 32, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: colors.accent }}>
            <Txt v="bodyS" color={colors.textOnAccent} style={{ fontFamily: fonts.bold }}>START</Txt>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {minutes ? <Pill label={`${minutes} MIN`} /> : null}
        <Pill label={DIFF[habit.difficulty]} />
        <Pill label={`+${XP.habit[habit.difficulty]} XP`} color={done ? colors.textTertiary : colors.accentLight} />
        {habit.useShort && <Pill label="SHORT" color={colors.accentLight} />}
        {habit.private && <Pill label="PRIVATE" />}
      </View>
    </Pressable>
  );
}

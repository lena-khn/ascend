import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { IconTile, Pill, success, tap, Txt } from '@/components/ui';
import { XP } from '@/lib/xp';
import type { Habit } from '@/store/app';
import { colors, glow, radius } from '@/theme';

const DIFF = { easy: 'EASY', medium: 'MEDIUM', hard: 'HARD' } as const;

/** Where a mission's main button goes: some missions are done inside their own screen. */
export function missionTarget(h: Habit): string | null {
  if (h.mission === 'workout') return '/workout';
  if (h.mission === 'read') return '/reading';
  if (h.mission === 'focus') return '/timer?mode=focus';
  if (h.mission === 'study') return '/timer?mode=focus';
  if (h.mission === 'breathe') return '/timer?mode=breathing';
  return null;
}

/**
 * A daily mission. Once completed it is locked and shows its completion time;
 * a genuine mistake goes through a transparent correction request (long press).
 */
export function MissionCard({ habit, done, at, onComplete, highlight }: { habit: Habit; done: boolean; at?: number; onComplete: () => void; highlight?: boolean }) {
  const target = missionTarget(habit);
  const time = at ? new Date(at).toTimeString().slice(0, 5) : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${habit.title}${done ? ', completed' : ''}`}
      onPress={() => { if (done) return; if (target) { tap(); router.push(target as never); } else { success(); onComplete(); } }}
      onLongPress={() => (done ? router.push(`/correct?kind=habit&id=${habit.id}`) : router.push(`/habit/${habit.id}`))}
      style={[{ padding: 14, gap: 10, borderRadius: radius.lg, backgroundColor: done ? colors.bgBase : colors.bgSurface, borderWidth: 1, borderColor: highlight ? colors.accent : done ? colors.borderSubtle : colors.borderStrong }, highlight && !done && glow]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconTile icon={habit.icon} color={done ? colors.textTertiary : colors.accentLight} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="headingS" color={done ? colors.textTertiary : colors.textPrimary}>{habit.title}</Txt>
          <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{habit.detail ?? habit.time}</Txt>
        </View>
        {done ? (
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={16} color={colors.textOnAccent} strokeWidth={3} /></View>
            <Txt v="caption" color={colors.textTertiary}>{time}</Txt>
          </View>
        ) : (
          <View style={{ paddingHorizontal: 12, height: 34, borderRadius: radius.md, borderWidth: 1, borderColor: colors.accent, justifyContent: 'center', backgroundColor: '#0B1430' }}>
            <Txt v="hudS" color={colors.textPrimary}>{target ? 'START' : 'DONE'}</Txt>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pill label={DIFF[habit.difficulty]} />
        {habit.minutes ? <Pill label={`${habit.minutes} MIN`} /> : null}
        <Pill label={`+${XP.habit[habit.difficulty]} XP`} color={done ? colors.textTertiary : colors.accentLight} />
        {habit.private && <Pill label="PRIVATE" />}
      </View>
    </Pressable>
  );
}

import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { success, tap, Txt } from '@/components/ui';
import { dateKey, daysBetween } from '@/lib/dates';
import { isDone, useApp, type Habit } from '@/store/app';
import { colors, radius } from '@/theme';

const MAX_ROWS = 6;

function Header({ title, link, onLink }: { title: string; link: string; onLink: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 }}>
      <Txt v="bodyMStrong">{title}</Txt>
      <Pressable accessibilityRole="link" hitSlop={8} onPress={() => { tap(); onLink(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        <Txt v="bodyS" color={colors.textSecondary}>{link}</Txt>
        <Icon name="chevR" size={13} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
}

/**
 * Everything scheduled today, in one list, so a habit you just added is always visible on Home.
 * The circle checks it off; the row opens the mission.
 */
export function TodayList({ habits }: { habits: Habit[] }) {
  const s = useApp();
  const today = dateKey();
  if (habits.length === 0) return null;
  const shown = habits.slice(0, MAX_ROWS);
  return (
    <View style={{ borderRadius: radius.xxl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden', paddingBottom: 6 }}>
      <Header title="Today's habits" link={habits.length > MAX_ROWS ? `All ${habits.length}` : 'All habits'} onLink={() => router.push('/habits')} />
      {shown.map((h) => {
        const done = isDone(s, h.id, today);
        return (
          <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.title}${done ? ', done' : ''}`} onPress={() => { tap(); router.push(`/mission/${h.id}` as never); }}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 48, opacity: pressed ? 0.7 : 1 })}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={`Mark ${h.title} as done`} hitSlop={10}
              onPress={() => { if (done) { tap(); router.push(`/mission/${h.id}` as never); return; } success(); s.toggleHabit(h.id); }}
              style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: done ? 0 : 1.5, borderColor: colors.borderStrong, backgroundColor: done ? colors.accent : 'transparent' }}>
              {done && <Icon name="check" size={14} color={colors.textOnAccent} strokeWidth={3} />}
            </Pressable>
            <Txt v="bodyM" numberOfLines={1} color={done ? colors.textTertiary : colors.textPrimary} style={{ flex: 1, minWidth: 0, textDecorationLine: done ? 'line-through' : 'none' }}>{h.title}</Txt>
            <Txt v="bodyS" color={colors.textTertiary}>{h.time}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Active goals with how far along their milestones are. Hidden until you have one. */
export function GoalsCard() {
  const goals = useApp((s) => s.goals).filter((g) => !g.completedAt);
  if (goals.length === 0) return null;
  const today = dateKey();
  return (
    <View style={{ borderRadius: radius.xxl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden', paddingBottom: 10 }}>
      <Header title="Your goals" link="All goals" onLink={() => router.push('/goals' as never)} />
      {goals.slice(0, 3).map((g) => {
        const done = g.milestones.filter((m) => m.done).length;
        const left = daysBetween(today, g.deadline);
        return (
          <Pressable key={g.id} accessibilityRole="button" accessibilityLabel={`${g.title}, ${done} of ${g.milestones.length} milestones`} onPress={() => { tap(); router.push(`/goal/${g.id}` as never); }}
            style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 8, gap: 6, opacity: pressed ? 0.7 : 1 })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt v="bodyM" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{g.title}</Txt>
              <Txt v="bodyS" color={colors.textTertiary}>{[g.milestones.length ? `${done}/${g.milestones.length}` : null, left >= 0 ? `${left}d left` : null].filter(Boolean).join(' · ')}</Txt>
            </View>
            <ProgressBar progress={g.milestones.length ? done / g.milestones.length : 0} height={4} color={colors.accent} />
          </Pressable>
        );
      })}
    </View>
  );
}

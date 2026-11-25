import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { success, tap, Txt } from '@/components/ui';
import { missionInfo } from '@/data/missions';
import { pathById, pathOfHabit } from '@/data/paths';
import { streakOf } from '@/lib/habits';
import { markOnce } from '@/lib/journey-metrics';
import { XP } from '@/lib/xp';
import { useApp, type Habit } from '@/store/app';
import { colors, fonts, pathColors, radius, tint } from '@/theme';

/**
 * Home's "what's next" card. One mission, clearly: what it is, how long, what it's worth,
 * a Start button, and a ✓ for when it's already done.
 */
export function NextMissionCard({ habit, index, total }: { habit: Habit; index: number; total: number }) {
  const s = useApp();
  const path = pathById(pathOfHabit(habit));
  const color = pathColors[path.id];
  const info = missionInfo(habit.mission);
  const minutes = habit.useShort ? info?.short.minutes ?? 5 : habit.minutes ?? 10;
  const title = habit.useShort && info ? info.short.title : habit.title;
  const k = streakOf(habit, s);
  const why = info?.why ?? habit.why;
  const meta = [path.name, `${minutes} min`, `+${XP.habit[habit.difficulty]} XP`].join(' · ');

  return (
    <Animated.View key={habit.id} entering={FadeIn.duration(250)} style={{ borderRadius: radius.xxl, padding: 20, gap: 16, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderStrong }}>
      {/* Where you are in today's list: one bar per mission, filled up to this one */}
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Txt v="bodyMStrong">{total > 1 ? 'Next up' : 'Today’s mission'}</Txt>
          {total > 1 && <Txt v="bodyS" color={colors.textTertiary}>{index + 1} of {total}</Txt>}
        </View>
        {total > 1 && (
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {Array.from({ length: total }, (_, i) => <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i < index ? colors.textSecondary : i === index ? colors.accent : colors.bgRaised }} />)}
          </View>
        )}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 52, height: 52, borderRadius: radius.lg, backgroundColor: tint(color, 0.14), alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={habit.icon} size={24} color={color} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="displayM" numberOfLines={2}>{title}</Txt>
          <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1}>{meta}</Txt>
        </View>
      </View>

      {!!why && <Txt v="bodyM" color={colors.textSecondary} numberOfLines={2}>{why}</Txt>}
      {k.count > 0 && <Txt v="bodyS" color={colors.textPrimary}>{k.count}-{k.unit} streak — keep it going.</Txt>}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Start ${title}`} onPress={() => { tap(); router.push(`/mission/${habit.id}` as never); }}
          style={({ pressed }) => ({ flex: 1, height: 52, borderRadius: radius.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
          <Txt v="bodyMStrong" color={colors.textOnAccent} style={{ fontFamily: fonts.bold, fontSize: 15 }}>Start</Txt>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Mark ${title} as done`} onPress={() => { success(); s.toggleHabit(habit.id); markOnce('firstMissionAt'); }}
          style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <Icon name="check" size={20} color={colors.textPrimary} strokeWidth={2.4} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

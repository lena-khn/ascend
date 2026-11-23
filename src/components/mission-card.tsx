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
  const meta = [`${minutes} min`, `+${XP.habit[habit.difficulty]} XP`, k.count > 0 ? `${k.count}-${k.unit} streak` : null].filter(Boolean).join('  ·  ');

  return (
    <Animated.View key={habit.id} entering={FadeIn.duration(250)} style={{ borderRadius: radius.xxl, padding: 20, gap: 18, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderStrong }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
          <Txt v="bodyS" color={colors.textSecondary}>{path.name}</Txt>
        </View>
        <Txt v="bodyS" color={colors.textTertiary}>Next up · {index + 1} of {total}</Txt>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: tint(color, 0.16), alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={habit.icon} size={30} color={color} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="displayM" numberOfLines={2}>{title}</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>{meta}</Txt>
        </View>
      </View>

      {!!why && <Txt v="bodyM" color={colors.textSecondary} numberOfLines={2}>{why}</Txt>}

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

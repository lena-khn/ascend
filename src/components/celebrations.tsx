import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp, FadeOut, FadeOutUp, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { AchievementBadge, LevelBadge, RankBadge } from '@/components/rpg';
import { Button, Orb, success, Txt } from '@/components/ui';
import { ACHIEVEMENTS } from '@/data/content';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';
import { duration, easing } from '@/theme/motion';

/** Shows queued rewards one at a time, above every screen. */
export function CelebrationHost() {
  const current = useApp((s) => s.celebrations[0]);
  const pop = useApp((s) => s.popCelebration);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!current) return;
    if (current.type === 'xp' || current.type === 'achievement') {
      const t = setTimeout(pop, current.type === 'xp' ? 1500 : 2600);
      return () => clearTimeout(t);
    }
    success();
  }, [current, pop]);

  if (!current) return null;

  if (current.type === 'xp') {
    return (
      <Animated.View key={`${current.label}-${current.amount}`} entering={FadeInDown.duration(duration.base).easing(easing.enter)} exiting={FadeOutUp.duration(duration.fast)} pointerEvents="none"
        style={{ position: 'absolute', top: insets.top + 8, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingLeft: 12, paddingRight: 18, borderRadius: radius.pill, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: 'rgba(47,107,255,0.5)', shadowColor: colors.accent, shadowOpacity: 0.45, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 12 }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bolt" size={16} color={colors.textOnAccent} filled />
        </View>
        <Txt v="hudM" color={colors.accent}>+{current.amount} XP</Txt>
        <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1} style={{ maxWidth: 180 }}>{current.label}</Txt>
      </Animated.View>
    );
  }

  if (current.type === 'achievement') {
    const a = ACHIEVEMENTS.find((x) => x.id === current.id);
    if (!a) { pop(); return null; }
    return (
      <Animated.View entering={FadeInUp.duration(duration.slow).easing(easing.enter)} exiting={FadeOut.duration(duration.fast)}
        style={{ position: 'absolute', left: 20, right: 20, bottom: insets.bottom + 104, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: radius.xl, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.borderStrong }}>
        <Pressable onPress={pop} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(230,236,247,0.12)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="star" size={24} color={colors.legendary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="hudS" color={colors.legendary}>ACHIEVEMENT UNLOCKED</Txt>
            <Txt v="headingS">{a.name}</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>{a.detail}</Txt>
          </View>
        </Pressable>
      </Animated.View>
    );
  }

  // Full-screen moments: level up, new rank, community unlocked.
  const title = current.type === 'level' ? 'Level up' : current.type === 'rank' ? 'New rank' : 'Community unlocked';
  const body =
    current.type === 'level' ? 'Every level here is real effort. Keep the pace that works for you.'
      : current.type === 'rank' ? `You earned ${current.rank}. New challenges and a new community are open.`
        : `${current.name} is open. Meet people at the same stage as you.`;
  return (
    <Animated.View entering={FadeIn.duration(duration.base)} exiting={FadeOut.duration(duration.base)} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(8,9,12,0.94)', alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <Orb size={520} color={colors.accent} opacity={0.45} style={{ top: '18%' }} />
      <Orb size={360} color={colors.epic} opacity={0.3} style={{ top: '34%', left: '30%' }} />
      <Animated.View entering={ZoomIn.duration(duration.celebrate).easing(easing.enter)} style={{ alignItems: 'center', gap: 18 }}>
        <Txt v="hudS" color={colors.accentLight}>{title.toUpperCase()}</Txt>
        {current.type === 'level' && <LevelBadge level={current.level} size={140} />}
        {current.type === 'rank' && <View style={{ transform: [{ scale: 1.6 }], marginVertical: 24 }}><RankBadge name={current.rank} /></View>}
        {current.type === 'community' && <AchievementBadge name={current.name} rarity="epic" />}
        <Txt v="displayL" center>{current.type === 'level' ? `Level ${current.level}` : current.type === 'rank' ? current.rank : current.name}</Txt>
        <Txt v="bodyL" color={colors.textSecondary} center style={{ maxWidth: 300 }}>{body}</Txt>
      </Animated.View>
      <View style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 24, gap: 10 }}>
        {current.type === 'community' && <Button label="Open community" onPress={() => { pop(); router.push('/communities'); }} />}
        <Button label="Continue" kind={current.type === 'community' ? 'ghost' : 'primary'} onPress={pop} />
      </View>
    </Animated.View>
  );
}

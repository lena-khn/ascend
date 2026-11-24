import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { tap, Txt } from '@/components/ui';
import { useApp } from '@/store/app';
import { colors, glow, radius, soft } from '@/theme';
import { easing } from '@/theme/motion';

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Home', icon: 'home' },
  habits: { label: 'Habits', icon: 'flame' },
  journey: { label: 'Journey', icon: 'target' },
  community: { label: 'Community', icon: 'users' },
  profile: { label: 'Profile', icon: 'user' },
};
const PAD = 6;
const SLIDE_MS = 320;

type Props = {
  state: { index: number; routes: { key: string; name: string }[] };
  navigateToTab: (routeKey: string) => void;
};

/** One tab: the icon lifts slightly and brightens when it becomes active. */
function TabItem({ label, icon, active, onPress, badge }: { label: string; icon: IconName; active: boolean; onPress: () => void; badge?: boolean }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(active ? 1 : 0);
  useEffect(() => { v.value = reduce ? (active ? 1 : 0) : withTiming(active ? 1 : 0, { duration: SLIDE_MS, easing: easing.standard }); }, [active, reduce, v]);
  const iconSt = useAnimatedStyle(() => ({ transform: [{ translateY: -2 * v.value }, { scale: 1 + 0.08 * v.value }], opacity: 0.55 + 0.45 * v.value }));
  const labelSt = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * v.value }));
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={label} onPress={onPress}
      style={{ flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
      <Animated.View style={iconSt}>
        <Icon name={icon} size={20} color={active ? colors.textPrimary : colors.textSecondary} strokeWidth={active ? 2.2 : 1.8} />
        {badge && <View style={{ position: 'absolute', top: -1, right: -3, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent, borderWidth: 1, borderColor: colors.bgBase }} />}
      </Animated.View>
      <Animated.View style={labelSt}>
        <Txt v="caption" color={active ? colors.textPrimary : colors.textSecondary} style={{ fontSize: 10 }}>{label}</Txt>
      </Animated.View>
    </Pressable>
  );
}

/** Floating tab bar: a rounded pill with a highlight that slides to the active tab, plus a + button. */
export function TabBar({ state, navigateToTab }: Props) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const routes = state.routes.filter((r) => TABS[r.name]);
  const activeIdx = Math.max(0, routes.findIndex((r) => r.key === state.routes[state.index]?.key));
  const [w, setW] = useState(0);
  const tabW = w > 0 ? (w - PAD * 2) / routes.length : 0;
  const x = useSharedValue(0);
  useEffect(() => {
    if (!tabW) return;
    x.value = reduce ? activeIdx * tabW : withTiming(activeIdx * tabW, { duration: SLIDE_MS, easing: easing.standard });
  }, [activeIdx, tabW, reduce, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const unread = useApp((s) => s.inbox.some((n) => !n.read));

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 14) }}>
      <LinearGradient pointerEvents="none" colors={['transparent', colors.bgBase]} locations={[0, 0.55]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 }} />
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[{ flex: 1, height: 64, borderRadius: radius.pill, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassBorder }, soft]}>
        <BlurView intensity={40} tint="dark" style={{ flex: 1, flexDirection: 'row', paddingHorizontal: PAD, alignItems: 'center', backgroundColor: colors.glass }}>
          {tabW > 0 && <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: PAD, top: 6, width: tabW, height: 52, borderRadius: radius.pill, backgroundColor: colors.bgRaised }, pill]} />}
          {routes.map((route, i) => {
            const tab = TABS[route.name];
            const active = i === activeIdx;
            return (
              <TabItem key={route.key} label={tab.label} icon={tab.icon} active={active} badge={route.name === 'index' && unread && !active}
                onPress={() => { if (!active) { tap(); navigateToTab(route.key); } }} />
            );
          })}
        </BlurView>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Quick add"
        onPress={() => { tap(); router.push('/quick-add'); }}
        style={({ pressed }) => [{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.95 : 1 }] }, glow]}>
        <Icon name="plus" size={26} color={colors.textOnAccent} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

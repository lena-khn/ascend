import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { tap, Txt } from '@/components/ui';
import { colors, glow, radius, soft } from '@/theme';

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Home', icon: 'home' },
  journey: { label: 'Journey', icon: 'target' },
  community: { label: 'Social', icon: 'users' },
  progress: { label: 'Progress', icon: 'chart' },
  profile: { label: 'Profile', icon: 'user' },
};

type Props = {
  state: { index: number; routes: { key: string; name: string }[] };
  navigateToTab: (routeKey: string) => void;
};

/** Floating tab bar: a rounded grey pill with the tabs, and a separate round + button for quick add. */
export function TabBar({ state, navigateToTab }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 14) }}>
      <LinearGradient pointerEvents="none" colors={['transparent', colors.bgBase]} locations={[0, 0.55]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 }} />
      <View style={[{ flex: 1, height: 64, borderRadius: radius.pill, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassBorder }, soft]}>
        <BlurView intensity={40} tint="light" style={{ flex: 1, flexDirection: 'row', paddingHorizontal: 6, alignItems: 'center', backgroundColor: colors.glass }}>
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const active = state.index === i;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.label}
              onPress={() => { if (!active) { tap(); navigateToTab(route.key); } }}
              style={{ flex: 1, height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: active ? colors.bgSurface : 'transparent' }}>
              <Icon name={tab.icon} size={20} color={active ? colors.textPrimary : colors.textTertiary} strokeWidth={active ? 2.2 : 1.8} />
              <Txt v="caption" color={active ? colors.textPrimary : colors.textTertiary} style={{ fontSize: 10 }}>{tab.label}</Txt>
            </Pressable>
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

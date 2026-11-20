import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { tap, Txt } from '@/components/ui';
import { colors, radius } from '@/theme';

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Home', icon: 'home' },
  plan: { label: 'Plan', icon: 'target' },
  community: { label: 'Community', icon: 'users' },
  progress: { label: 'Progress', icon: 'chart' },
  profile: { label: 'Profile', icon: 'user' },
};

type Props = {
  state: { index: number; routes: { key: string; name: string }[] };
  navigateToTab: (routeKey: string) => void;
};

/** Matches the Figma "TabBar" component: pill indicator behind the active icon. */
export function TabBar({ state, navigateToTab }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: colors.bgSurface, borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12), paddingHorizontal: 8 }}>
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
            style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <View style={{ width: 52, height: 30, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.accentSoft : 'transparent' }}>
              <Icon name={tab.icon} size={22} color={active ? colors.accentLight : colors.textTertiary} strokeWidth={active ? 2.2 : 1.8} />
            </View>
            <Txt v="caption" color={active ? colors.textPrimary : colors.textTertiary}>{tab.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

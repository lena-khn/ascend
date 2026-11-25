import type { ReactNode } from 'react';
import { View } from 'react-native';

import { PressScale } from '@/components/motion';
import { Label, tap } from '@/components/ui';
import { colors, radius } from '@/theme';

/** Equal options in one frosted tray; never wraps. */
export function Tray({ children }: { children: ReactNode }) {
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      {children}
    </View>
  );
}

/** One choice in a tray: the chosen one fills white like ASCEND's primary button. */
export function Option({ on, onPress, label, sub, lead }: { on: boolean; onPress: () => void; label: string; sub?: string; lead?: ReactNode }) {
  return (
    <PressScale onPress={() => { tap(); onPress(); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={sub ? `${label}, ${sub}` : label} scaleTo={0.95}
      style={[{ flex: 1, minWidth: 0, minHeight: sub ? 54 : 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: 6, backgroundColor: on ? colors.accent : 'transparent' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
        {lead}
        <Label v="bodyMStrong" center color={on ? colors.textOnAccent : colors.textPrimary} style={{ flexShrink: 1, fontVariant: ['tabular-nums'] }}>{label}</Label>
      </View>
      {sub && <Label v="caption" center color={on ? 'rgba(0,0,0,0.55)' : colors.textTertiary} style={{ alignSelf: 'stretch', fontSize: 10 }}>{sub}</Label>}
    </PressScale>
  );
}


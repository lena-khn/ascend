import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Label, tap, Txt } from '@/components/ui';
import { colors, radius, tint } from '@/theme';

// Building blocks for "My Development Plan" (src/app/plan-setup.tsx). Deliberately separate from
// the onboarding components (src/components/onboarding.tsx): plan setup is its own experience.

/** Numbered step dots with the current step's name: "3 · Priorities". */
export function PlanProgress({ labels, index }: { labels: string[]; index: number }) {
  return (
    <View style={{ gap: 8 }} accessibilityLabel={`Step ${index + 1} of ${labels.length}: ${labels[index]}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {labels.map((l, i) => {
          const done = i < index;
          const on = i === index;
          return (
            <View key={l} style={{ flexDirection: 'row', alignItems: 'center', flex: i === labels.length - 1 ? 0 : 1 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: done || on ? colors.accent : colors.bgElevated, borderWidth: on ? 0 : 1, borderColor: colors.borderStrong }}>
                {done ? <Icon name="check" size={11} color={colors.textOnAccent} strokeWidth={3} /> : <Txt v="caption" color={on ? colors.textOnAccent : colors.textTertiary}>{i + 1}</Txt>}
              </View>
              {i < labels.length - 1 && <View style={{ flex: 1, height: 2, marginHorizontal: 3, borderRadius: 1, backgroundColor: done ? colors.accent : colors.bgElevated }} />}
            </View>
          );
        })}
      </View>
      <Label v="caption" color={colors.textTertiary}>{labels[index]}</Label>
    </View>
  );
}

/** Question heading for a plan step. */
export function PlanQuestion({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Txt v="headingL">{title}</Txt>
      {sub && <Txt v="bodyS" color={colors.textSecondary}>{sub}</Txt>}
    </View>
  );
}

/** Compact focus-area tile: icon, name and a line, in two columns. */
export function FocusTile({ label, sub, icon, selected, onPress, badge }: { label: string; sub?: string; icon: IconName; selected: boolean; onPress: () => void; badge?: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={label} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: selected ? colors.accent : colors.glassBorder, backgroundColor: selected ? tint(colors.accent, 0.1) : pressed ? colors.bgElevated : colors.glassCard })}>
      <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.accent : colors.bgElevated }}>
        <Icon name={icon} size={16} color={selected ? colors.textOnAccent : colors.textSecondary} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="bodyMStrong" numberOfLines={2}>{label}</Txt>
        {sub && <Txt v="caption" color={colors.textTertiary} numberOfLines={2}>{sub}</Txt>}
      </View>
      {badge && <View style={{ position: 'absolute', top: 6, right: 6, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}><Txt v="caption" color={colors.textOnAccent}>{badge}</Txt></View>}
    </Pressable>
  );
}

export const TileGrid = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 }}>{children}</View>;

/** One answer in a single-choice list: glass row with a radio ring. */
export function PlanOption({ label, sub, icon, selected, onPress, right }: { label: string; sub?: string; icon?: IconName; selected: boolean; onPress: () => void; right?: ReactNode }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={label} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: selected ? colors.accent : colors.glassBorder, backgroundColor: selected ? tint(colors.accent, 0.1) : pressed ? colors.bgElevated : colors.glassCard })}>
      {icon && <Icon name={icon} size={18} color={selected ? colors.textPrimary : colors.textTertiary} />}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Txt v="bodyMStrong">{label}</Txt>
        {sub && <Txt v="caption" color={colors.textTertiary}>{sub}</Txt>}
      </View>
      {right ?? (
        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: selected ? colors.accent : colors.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
          {selected && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} />}
        </View>
      )}
    </Pressable>
  );
}

/** A big-number tile for choices like plan length. */
export function NumberTile({ value, unit, sub, selected, onPress }: { value: string; unit: string; sub?: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={`${value} ${unit}`} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ width: '48.5%', minHeight: 96, padding: 14, gap: 2, borderRadius: radius.xl, borderWidth: 1, borderColor: selected ? colors.accent : colors.glassBorder, backgroundColor: selected ? colors.accent : pressed ? colors.bgElevated : colors.glassCard })}>
      <Txt v="hudL" color={selected ? colors.textOnAccent : colors.textPrimary}>{value}</Txt>
      <Txt v="bodyMStrong" color={selected ? colors.textOnAccent : colors.textSecondary}>{unit}</Txt>
      {sub && <Txt v="caption" color={selected ? colors.textOnAccent : colors.textTertiary}>{sub}</Txt>}
    </Pressable>
  );
}

/** Multi-select chips for specific goals. */
export function GoalChip({ label, icon, selected, onPress }: { label: string; icon: IconName; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 38, borderRadius: radius.pill, borderWidth: 1, borderColor: selected ? colors.accent : colors.glassBorder, backgroundColor: selected ? colors.accent : colors.glassCard }}>
      <Icon name={selected ? 'check' : icon} size={13} color={selected ? colors.textOnAccent : colors.textTertiary} strokeWidth={selected ? 3 : undefined} />
      <Txt v="bodyS" color={selected ? colors.textOnAccent : colors.textSecondary}>{label}</Txt>
    </Pressable>
  );
}

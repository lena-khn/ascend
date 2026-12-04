import { usePathname } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/icon';
import { PressScale } from '@/components/motion';
import { Button, Label, Screen, tap, Txt } from '@/components/ui';
import { TOTAL_STEPS } from '@/store/onboarding';
import { colors, glow, radius, tint } from '@/theme';
import { duration, easing } from '@/theme/motion';
import { track } from '@/lib/telemetry';

export function StepBar({ step, total = TOTAL_STEPS }: { step: number; total?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`Step ${step} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < step ? colors.accent : colors.bgRaised }} />
      ))}
    </View>
  );
}

export function OnboardingStep({ step, title, subtitle, cta, onNext, disabled, secondary, onSecondary, children }: {
  step: number; title: string; subtitle?: string; cta: string; onNext: () => void; disabled?: boolean; secondary?: string; onSecondary?: () => void; children: ReactNode;
}) {
  // Onboarding funnel: which step people reach (the step number and screen, nothing they answered).
  const path = usePathname();
  useEffect(() => { track('onboarding_step', { index: step, step: path.replace(/^\//, '') || 'start' }); }, [step, path]);
  return (
    <Screen footer={<>{secondary && <Button label={secondary} kind="ghost" onPress={onSecondary} />}<Button label={cta} onPress={onNext} disabled={disabled} /></>}>
      {step > 0 && <StepBar step={step} />}
      <Animated.View entering={FadeInDown.duration(duration.slow).easing(easing.enter)} style={{ gap: 8 }}>
        <Txt v="displayM">{title}</Txt>
        {subtitle && <Txt v="bodyM" color={colors.textSecondary}>{subtitle}</Txt>}
      </Animated.View>
      {children}
    </Screen>
  );
}

/** Full-width selectable row with optional icon and subtitle (radio or checkbox look). */
export function OptionRow({ label, sub, selected, onPress, icon, color = colors.accent }: { label: string; sub?: string; selected: boolean; onPress: () => void; icon?: IconName; color?: string }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => { tap(); onPress(); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.lg, borderWidth: selected ? 1.5 : 1, borderColor: selected ? color : colors.borderSubtle, backgroundColor: selected ? tint(color, 0.12) : colors.bgSurface }}>
      {icon && (
        <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(color, 0.18) }}>
          <Icon name={icon} size={18} color={color} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="bodyMStrong">{label}</Txt>
        {sub && <Txt v="bodyS" color={colors.textTertiary}>{sub}</Txt>}
      </View>
      <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? color : 'transparent', borderWidth: selected ? 0 : 2, borderColor: colors.borderStrong }}>
        {selected && <Icon name="check" size={13} color={colors.textOnAccent} strokeWidth={3} />}
      </View>
    </Pressable>
  );
}

/** Half-width card used for areas and training paths. */
export function GridCard({ title, sub, icon, color, selected, onPress, height = 96 }: { title: string; sub?: string; icon: IconName; color: string; selected: boolean; onPress: () => void; height?: number }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={() => { tap(); onPress(); }}
      style={{ width: '48.5%', minHeight: height, padding: 14, gap: 10, borderRadius: radius.xl, borderWidth: selected ? 1.5 : 1, borderColor: selected ? color : colors.borderSubtle, backgroundColor: selected ? tint(color, 0.12) : colors.bgSurface }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(color, 0.18) }}>
          <Icon name={icon} size={18} color={color} />
        </View>
        {selected && <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={13} color={colors.textOnAccent} strokeWidth={3} /></View>}
      </View>
      <Txt v={sub ? 'headingS' : 'bodyMStrong'}>{title}</Txt>
      {sub && <Txt v="bodyS" color={colors.textSecondary}>{sub}</Txt>}
    </Pressable>
  );
}

export const Grid = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>{children}</View>;

/** Centered outlined choice, like the reference "How old are you?" screen. Selected = blue edge + glow. */
export function ChoiceBox({ label, sub, selected, onPress }: { label: string; sub?: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => { tap(); onPress(); }}
      style={[{ minHeight: 60, paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 2, borderColor: selected ? colors.accent : colors.borderStrong, backgroundColor: selected ? colors.accentSoft : colors.bgSurface }, selected && glow]}>
      <Txt v="headingS" center>{label}</Txt>
      {sub && <Txt v="bodyS" color={colors.textTertiary} center>{sub}</Txt>}
    </Pressable>
  );
}

/** Wrapping pill list for multi-select answers. */
/**
 * One-choice range picker (age): equal tiles in a frosted tray. The chosen tile fills white like
 * ASCEND's primary button; the rest stay quiet. Never wraps — labels shrink to fit on small phones.
 */
export function RangeSelect({ label, note, options, value, onChange }: { label: string; note?: string; options: readonly string[]; value: string | null; onChange: (v: string) => void }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Txt v="headingS">{label}</Txt>
        {note && (
          <Label v="caption" color={colors.textTertiary} style={{ flexShrink: 1 }}>{note}</Label>
        )}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={label}
        style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        {options.map((o) => {
          const on = value === o;
          return (
            <PressScale key={o} onPress={() => { tap(); onChange(o); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${o} years`} scaleTo={0.94}
              style={[{ flex: 1, minWidth: 0, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, backgroundColor: on ? colors.accent : 'transparent' }]}>
              <Label v="bodyMStrong" center color={on ? colors.textOnAccent : colors.textSecondary} style={{ alignSelf: 'stretch', fontVariant: ['tabular-nums'] }}>{o}</Label>
            </PressScale>
          );
        })}
      </View>
    </View>
  );
}

export function PillSelect({ options, selected, onToggle }: { options: string[]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = selected.includes(o);
        return (
          <Pressable key={o} onPress={() => { tap(); onToggle(o); }} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
            style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? colors.accent : colors.borderStrong, backgroundColor: on ? colors.accentSoft : colors.bgSurface }}>
            <Txt v="bodyMStrong" color={on ? colors.textPrimary : colors.textSecondary}>{o}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

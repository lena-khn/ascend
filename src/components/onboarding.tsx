import { router, usePathname } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, ZoomIn } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/icon';
import { PressScale } from '@/components/motion';
import { Button, IconButton, Label, Screen, tap, Txt } from '@/components/ui';
import { TOTAL_STEPS } from '@/store/onboarding';
import { colors, radius } from '@/theme';
import { duration, easing } from '@/theme/motion';
import { track } from '@/lib/telemetry';

export function StepBar({ step, total = TOTAL_STEPS }: { step: number; total?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`Step ${step} of ${total}`}>
      {Array.from({ length: total }, (_, i) => <Segment key={i} on={i < step} />)}
    </View>
  );
}

/** One progress segment; the newly reached one fills from the left. */
function Segment({ on }: { on: boolean }) {
  const reduce = useReducedMotion();
  const fill = useSharedValue(on ? 1 : 0);
  useEffect(() => { fill.value = reduce ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: 520, easing: easing.enter }); }, [on, reduce, fill]);
  const st = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.bgRaised, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 4, borderRadius: 2, backgroundColor: colors.accent }, st]} />
    </View>
  );
}

export function OnboardingStep({ step, title, subtitle, cta, onNext, disabled, secondary, onSecondary, reaction, children }: {
  step: number; title: string; subtitle?: string; cta: string; onNext: () => void; disabled?: boolean; secondary?: string; onSecondary?: () => void;
  /** A short reply to the current answer, shown under the choices ("That's about 5 hours a week."). */
  reaction?: string | null; children: ReactNode;
}) {
  // Onboarding funnel: which step people reach (the step number and screen, nothing they answered).
  const path = usePathname();
  useEffect(() => { track('onboarding_step', { index: step, step: path.replace(/^\//, '') || 'start' }); }, [step, path]);
  const back = () => { tap(); if (router.canGoBack()) router.back(); else router.replace('/welcome' as never); };
  return (
    <Screen footer={<>{secondary && <Button label={secondary} kind="ghost" onPress={onSecondary} />}<Button label={cta} onPress={onNext} disabled={disabled} /></>}>
      {step > 0 && (
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <IconButton icon="chevL" label="Back" onPress={back} />
            <Txt v="caption" color={colors.textTertiary} style={{ fontVariant: ['tabular-nums'], letterSpacing: 0.6 }}>STEP {step} OF {TOTAL_STEPS}</Txt>
            <View style={{ width: 40 }} />
          </View>
          <StepBar step={step} />
        </View>
      )}
      <Animated.View entering={FadeInDown.duration(duration.slow).easing(easing.enter)} style={{ gap: 8, marginTop: 4 }}>
        <Txt v="displayM">{title}</Txt>
        {subtitle && <Txt v="bodyM" color={colors.textSecondary}>{subtitle}</Txt>}
      </Animated.View>
      {children}
      {/* Keyed by its text, so each new answer gets its own quick fade. */}
      <View style={{ minHeight: 22 }} accessibilityLiveRegion="polite">
        {reaction ? <Animated.View key={reaction} entering={FadeIn.duration(260)} exiting={FadeOut.duration(120)}><Txt v="bodyM" color={colors.textSecondary}>{reaction}</Txt></Animated.View> : null}
      </View>
    </Screen>
  );
}

// ---- One selection style for every question ----------------------------------------------------
// Matches the approved welcome screen: quiet charcoal cards, plain line icons, and the chosen answer
// marked in white (the same white as the primary button). No tinted icon boxes, no glow; steel blue
// is kept for progress only. Every picker below uses these three pieces, so no two steps look different.

const card = (on: boolean) => ({ borderRadius: radius.lg, borderWidth: on ? 1.5 : 1, borderColor: on ? colors.accent : colors.borderSubtle, backgroundColor: on ? colors.bgElevated : colors.bgSurface });

/** Radio ring (single choice) or check square (multiple choice), white when chosen. */
function Mark({ on, multi }: { on: boolean; multi?: boolean }) {
  const r = multi ? 6 : 11;
  return (
    <View style={{ width: 22, height: 22, flexShrink: 0, borderRadius: r, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accent : 'transparent', borderWidth: on ? 0 : 1.5, borderColor: colors.borderStrong }}>
      {on && <Animated.View entering={ZoomIn.springify().damping(14).stiffness(260)}><Icon name="check" size={13} color={colors.textOnAccent} strokeWidth={3} /></Animated.View>}
    </View>
  );
}

/** Full-width selectable row with optional icon and subtitle. (`color` is accepted for old callers; the look is always the same.) */
export function OptionRow({ label, sub, selected, onPress, icon, multi }: { label: string; sub?: string; selected: boolean; onPress: () => void; icon?: IconName; color?: string; multi?: boolean }) {
  return (
    <PressScale accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: selected }} accessibilityLabel={sub ? `${label}. ${sub}` : label} onPress={() => { tap(); onPress(); }} scaleTo={0.985}
      style={[card(selected), { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 14, paddingHorizontal: 16 }]}>
      {icon && <View style={{ width: 20, height: 20, flexShrink: 0 }}><Icon name={icon} size={20} color={selected ? colors.textPrimary : colors.textSecondary} strokeWidth={1.8} /></View>}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v="bodyMStrong">{label}</Txt>
        {sub && <Txt v="bodyS" color={colors.textTertiary}>{sub}</Txt>}
      </View>
      <Mark on={selected} multi={multi} />
    </PressScale>
  );
}

/** Half-width tile for multiple choice: icon and label on one line, a check square on the right. */
export function GridCard({ title, sub, icon, selected, onPress, height = 60 }: { title: string; sub?: string; icon: IconName; color?: string; selected: boolean; onPress: () => void; height?: number }) {
  return (
    <PressScale accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={title} onPress={() => { tap(); onPress(); }} scaleTo={0.97}
      style={[card(selected), { width: '48.5%', minHeight: height, paddingHorizontal: 14, paddingVertical: 12, gap: 6, justifyContent: 'center' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 18, height: 18, flexShrink: 0 }}><Icon name={icon} size={18} color={selected ? colors.textPrimary : colors.textSecondary} strokeWidth={1.8} /></View>
        <Txt v="bodyMStrong" numberOfLines={2} style={{ flex: 1, minWidth: 0 }}>{title}</Txt>
        <Mark on={selected} multi />
      </View>
      {sub && <Txt v="bodyS" color={colors.textSecondary}>{sub}</Txt>}
    </PressScale>
  );
}

export const Grid = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>{children}</View>;

/** Single choice with a title and a short line (kept for older callers): same as OptionRow. */
export function ChoiceBox({ label, sub, selected, onPress }: { label: string; sub?: string; selected: boolean; onPress: () => void }) {
  return <OptionRow label={label} sub={sub} selected={selected} onPress={onPress} />;
}

export type Choice<T extends string | number> = { id: T; label: string; sub?: string; icon?: IconName };

/**
 * One question, one answer: a single grouped list with hairline dividers (like Settings and Profile),
 * not a stack of separate cards. The chosen row lifts slightly and gets the white mark.
 */
export function ChoiceList<T extends string | number>({ items, value, onChange }: { items: readonly Choice<T>[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <View accessibilityRole="radiogroup" style={{ borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.bgSurface, overflow: 'hidden' }}>
      {items.map((it, i) => {
        const on = it.id === value;
        return (
          <PressScale key={String(it.id)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={it.sub ? `${it.label}. ${it.sub}` : it.label}
            onPress={() => { tap(); onChange(it.id); }} scaleTo={0.99} dimTo={0.8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingVertical: 14, paddingHorizontal: 16, backgroundColor: on ? colors.bgElevated : 'transparent', borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: colors.borderStrong }}>
            {it.icon && <View style={{ width: 20, height: 20, flexShrink: 0 }}><Icon name={it.icon} size={20} color={on ? colors.textPrimary : colors.textSecondary} strokeWidth={1.8} /></View>}
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt v="bodyMStrong" color={on ? colors.textPrimary : colors.textSecondary}>{it.label}</Txt>
              {it.sub && <Txt v="bodyS" color={colors.textTertiary}>{it.sub}</Txt>}
            </View>
            <Mark on={on} />
          </PressScale>
        );
      })}
    </View>
  );
}

/** Multiple choice as pills that wrap: icon + label; chosen = white, like the primary button. */
export function PillToggles<T extends string>({ items, selected, onToggle }: { items: readonly { id: T; label: string; icon?: IconName }[]; selected: readonly T[]; onToggle: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {items.map((it) => {
        const on = selected.includes(it.id);
        return (
          <PressScale key={it.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={it.label} onPress={() => { tap(); onToggle(it.id); }} scaleTo={0.94}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingLeft: it.icon ? 14 : 18, paddingRight: 18, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? colors.accent : colors.borderStrong, backgroundColor: on ? colors.accent : colors.bgSurface }}>
            {it.icon && <View style={{ width: 17, height: 17, flexShrink: 0 }}><Icon name={on ? 'check' : it.icon} size={17} color={on ? colors.textOnAccent : colors.textSecondary} strokeWidth={on ? 2.6 : 1.8} /></View>}
            <Txt v="bodyMStrong" color={on ? colors.textOnAccent : colors.textPrimary}>{it.label}</Txt>
          </PressScale>
        );
      })}
    </View>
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
            style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, borderColor: on ? colors.accent : colors.borderSubtle, borderWidth: on ? 1.5 : 1, backgroundColor: on ? colors.bgElevated : colors.bgSurface }}>
            <Txt v="bodyMStrong" color={on ? colors.textPrimary : colors.textSecondary}>{o}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { EagleMark } from '@/components/eagle';
import { PressScale } from '@/components/motion';
import { Icon, type IconName } from '@/components/icon';
import { useApp } from '@/store/app';
import { colors, fonts, glow, gutter, radius, soft, tint, type, type TypeVariant } from '@/theme';

const hapticsOn = () => Platform.OS !== 'web' && useApp.getState().prefs.haptics !== false;
export const tap = () => { if (hapticsOn()) Haptics.selectionAsync(); };
export const success = () => { if (hapticsOn()) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); };

// ---- Text ----------------------------------------------------------------------------
type TxtProps = TextProps & { v?: TypeVariant; color?: string; center?: boolean; style?: StyleProp<TextStyle> };
/**
 * How far each text style may grow with the phone's font-size setting. Text still scales for
 * readability, but large titles and numbers grow less, so cards, pills and tabs keep their shape
 * (uncapped, a 1.3–2x system font made labels wrap and pushed icons off screen).
 */
const MAX_SCALE: Partial<Record<TypeVariant, number>> = {
  displayXL: 1.1, displayL: 1.1, displayM: 1.15, poster: 1.1, timer: 1, hudXL: 1.1, hudL: 1.15,
  headingL: 1.2, headingM: 1.25, hudM: 1.2, caption: 1.2, hudS: 1.2, bodyS: 1.25,
};
export function Txt({ v = 'bodyM', color = colors.textPrimary, center, style, maxFontSizeMultiplier, ...rest }: TxtProps) {
  return <Text maxFontSizeMultiplier={maxFontSizeMultiplier ?? MAX_SCALE[v] ?? 1.3} {...rest} style={[type[v], { color }, center && { textAlign: 'center' }, style]} />;
}

/** Text that must stay on one line (tabs, segmented controls, pills): shrinks to fit instead of wrapping. */
export function Label(props: TxtProps) {
  return <Txt numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1} {...props} />;
}

// ---- Buttons -------------------------------------------------------------------------
type ButtonProps = { label: string; onPress?: () => void; kind?: 'primary' | 'secondary' | 'ghost'; icon?: IconName; disabled?: boolean; style?: StyleProp<ViewStyle> };
/** Primary: solid white pill. Secondary: smoked glass with a hairline edge (as on the welcome screen). Ghost: text only. */
export function Button({ label, onPress, kind = 'primary', icon, disabled, style }: ButtonProps) {
  const primary = kind === 'primary';
  const fg = disabled ? colors.textTertiary : kind === 'ghost' ? colors.textSecondary : primary ? colors.textOnAccent : colors.textPrimary;
  // A screen that asks for a compact button (an explicit height) gets it: the default min-height
  // is only there so labels never clip, not to inflate small inline buttons.
  const asked = StyleSheet.flatten(style)?.height;
  const compact = typeof asked === 'number' ? { minHeight: asked, paddingVertical: 0 } : null;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => { tap(); onPress?.(); }}
      dimTo={0.88}
      style={[
        s.button,
        kind !== 'ghost' && (primary && !disabled ? { backgroundColor: colors.accent } : s.secondary),
        primary && !disabled && glow,
        style,
        compact,
      ]}>
      {icon && <Icon name={icon} size={16} color={fg} />}
      <Txt v="bodyMStrong" color={fg} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.semibold, fontSize: 15, flexShrink: 1 }}>{label}</Txt>
    </PressScale>
  );
}

export function IconButton({ icon, onPress, label, size = 40 }: { icon: IconName; onPress?: () => void; label: string; size?: number }) {
  return (
    <PressScale accessibilityLabel={label} accessibilityRole="button" onPress={() => { tap(); onPress?.(); }} hitSlop={8} scaleTo={0.9} dimTo={0.75}
      style={{ width: size, height: size, borderRadius: radius.pill, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} />
    </PressScale>
  );
}

// ---- Chip / Toggle / Input -----------------------------------------------------------
export function Chip({ label, selected, onPress, color = colors.accent }: { label: string; selected?: boolean; onPress?: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { tap(); onPress?.(); }}
      style={[s.chip, { backgroundColor: selected ? tint(color, 0.14) : colors.bgSurface, borderColor: selected ? color : colors.borderSubtle }]}>
      <Txt v="bodyMStrong" color={selected ? color : colors.textSecondary} numberOfLines={1} maxFontSizeMultiplier={1.2}>{label}</Txt>
    </Pressable>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => { tap(); onChange(!value); }}
      style={[s.toggle, { backgroundColor: value ? colors.steel : colors.bgRaised, alignItems: value ? 'flex-end' : 'flex-start' }]}>
      <View style={[s.knob, { backgroundColor: value ? colors.textOnAccent : colors.textSecondary }]} />
    </Pressable>
  );
}

export function Input({ label, value, onChangeText, placeholder, secure, multiline, email }: { label: string; value: string; onChangeText: (t: string) => void; placeholder?: string; secure?: boolean; multiline?: boolean; email?: boolean }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt v="bodyS" color={colors.textSecondary}>{label}</Txt>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        maxFontSizeMultiplier={1.3}
        secureTextEntry={secure}
        multiline={multiline}
        // Emails and passwords: no auto-capitals or autocorrect (Android keyboards capitalise by default).
        {...(email ? { keyboardType: 'email-address' as const, autoComplete: 'email' as const, textContentType: 'emailAddress' as const } : null)}
        {...(email || secure ? { autoCapitalize: 'none' as const, autoCorrect: false } : null)}
        style={[s.input, type.bodyL, { color: colors.textPrimary }, multiline && { minHeight: 96, paddingTop: 14, textAlignVertical: 'top', borderRadius: radius.xl }]}
      />
    </View>
  );
}

// ---- Layout --------------------------------------------------------------------------
export function Card({ children, style, onPress, accent }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accent?: string }) {
  const base = [s.card, accent && { borderColor: accent, backgroundColor: tint(accent, 0.08) }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <PressScale onPress={() => { tap(); onPress(); }} scaleTo={0.985} dimTo={0.88} style={base}>
      {children}
    </PressScale>
  );
}

export function IconTile({ icon, color, size = 40, solid }: { icon: IconName; color: string; size?: number; solid?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.35, backgroundColor: solid ? color : tint(color, 0.18), alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.5} color={solid ? colors.textOnAccent : color} />
    </View>
  );
}

export function Row({ children, gap = 12, style, between }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; between?: boolean }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, between && { justifyContent: 'space-between' }, style]}>{children}</View>;
}

/**
 * The ASCEND eyebrow from the welcome screen: a short steel rule and spaced capitals. Names a section
 * without a heavy heading. Use one per section at most.
 */
export function Eyebrow({ text, color = colors.steel, style, rule = true }: { text: string; color?: string; style?: StyleProp<ViewStyle>; /** Off when an icon already leads the line. */ rule?: boolean }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]}>
      {rule && <View style={{ width: 16, height: 1, backgroundColor: color, opacity: 0.7 }} />}
      <Txt v="hudS" color={color} numberOfLines={1} style={{ letterSpacing: 1.8, fontSize: 10.5, flexShrink: 1 }} maxFontSizeMultiplier={1.1}>{text.toUpperCase()}</Txt>
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row between style={{ marginTop: 8 }}>
      <Txt v="headingM" numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Txt>
      {action && <Pressable hitSlop={8} onPress={onAction} style={{ flexShrink: 0 }}><Txt v="bodyMStrong" color={colors.steel} numberOfLines={1}>{action}</Txt></Pressable>}
    </Row>
  );
}

export function TopBar({ title, right }: { title?: string; right?: ReactNode }) {
  return (
    <Row between style={{ minHeight: 56 }}>
      <IconButton icon="chevL" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Txt v="headingM" numberOfLines={1} style={{ flex: 1, textAlign: 'center', marginHorizontal: 8 }}>{title ?? ''}</Txt>
      {right ?? <View style={{ width: 40 }} />}
    </Row>
  );
}

/** Standard screen: safe area, dark background, optional scroll, room for the tab bar. */
export function Screen({ children, scroll = true, tabs, footer, orbs }: { children: ReactNode; scroll?: boolean; tabs?: boolean; footer?: ReactNode; orbs?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [footerH, setFooterH] = useState(footer ? 84 : 0);
  const bottom = (tabs ? 112 : 24) + (footer ? footerH : 0);
  return (
    // The app draws edge-to-edge, so Android no longer resizes the window for the keyboard: avoid it
    // here on both platforms, so inputs and the sticky footer button stay above the keyboard.
    <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={{ flex: 1, backgroundColor: colors.bgBase }}>
      {/* Plain background by default; a screen can still pass its own backdrop. */}
      {orbs && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>{orbs}</View>}
      {scroll ? (
        // `handled`: a tap on a button while the keyboard is open works first time (it used to only
        // close the keyboard, which felt like a delayed or broken button).
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: gutter, paddingBottom: insets.bottom + bottom, gap: 16 }} showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: gutter, paddingBottom: insets.bottom + bottom, gap: 16 }}>{children}</View>
      )}
      {footer && <View onLayout={(e) => setFooterH(e.nativeEvent.layout.height - insets.bottom)} style={[s.footer, { paddingBottom: insets.bottom + 16 }]}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

// ---- Brand ---------------------------------------------------------------------------
/** Soft blurred glow, like the Figma orbs (radial gradient fading to transparent). */
export function Orb({ size, color, opacity = 0.5, style }: { size: number; color: string; opacity?: number; style?: StyleProp<ViewStyle> }) {
  const id = `orb-${color.replace('#', '')}-${size}`;
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** The ASCEND logo (the eagle). */
export function Emblem({ size = 56 }: { size?: number }) {
  return <EagleMark size={size} />;
}

export function Pill({ label, color = colors.textSecondary, bg }: { label: string; color?: string; bg?: string }) {
  return (
    <View style={{ paddingHorizontal: 8, minHeight: 24, paddingVertical: 3, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: bg ?? colors.bgElevated }}>
      <Txt v="hudS" color={color} numberOfLines={1} maxFontSizeMultiplier={1.1}>{label}</Txt>
    </View>
  );
}

export function Empty({ icon, title, body, action, onAction }: { icon: IconName; title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
      <IconTile icon={icon} color={colors.steel} size={48} />
      <Txt v="headingM" center>{title}</Txt>
      <Txt v="bodyM" color={colors.textSecondary} center>{body}</Txt>
      {action && <Button label={action} kind="secondary" onPress={onAction} style={{ marginTop: 6, alignSelf: 'stretch' }} />}
    </Card>
  );
}

const s = StyleSheet.create({
  button: { minHeight: 54, paddingVertical: 10, borderRadius: radius.pill, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondary: { backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)' },
  chip: { minHeight: 36, paddingVertical: 6, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  toggle: { width: 48, height: 28, borderRadius: radius.pill, padding: 3, justifyContent: 'center' },
  knob: { width: 22, height: 22, borderRadius: 11 },
  input: { minHeight: 52, borderRadius: radius.pill, paddingHorizontal: 18, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder },
  card: { backgroundColor: colors.glassCard, borderRadius: radius.xxl, borderWidth: 1, borderColor: colors.glassBorder, padding: 16, gap: 12, ...soft },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24, paddingTop: 12, gap: 10, backgroundColor: colors.bgBase },
});

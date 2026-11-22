import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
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
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Icon, type IconName } from '@/components/icon';
import { useApp } from '@/store/app';
import { colors, fonts, glow, gutter, radius, soft, tint, type, type TypeVariant } from '@/theme';

const hapticsOn = () => Platform.OS !== 'web' && useApp.getState().prefs.haptics !== false;
export const tap = () => { if (hapticsOn()) Haptics.selectionAsync(); };
export const success = () => { if (hapticsOn()) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); };

// ---- Text ----------------------------------------------------------------------------
type TxtProps = TextProps & { v?: TypeVariant; color?: string; center?: boolean; style?: StyleProp<TextStyle> };
export function Txt({ v = 'bodyM', color = colors.textPrimary, center, style, ...rest }: TxtProps) {
  return <Text {...rest} style={[type[v], { color }, center && { textAlign: 'center' }, style]} />;
}

// ---- Buttons -------------------------------------------------------------------------
type ButtonProps = { label: string; onPress?: () => void; kind?: 'primary' | 'secondary' | 'ghost'; icon?: IconName; disabled?: boolean; style?: StyleProp<ViewStyle> };
/**
 * Primary: solid dark-blue pill, bold uppercase label, soft glow.
 * Secondary: grey pill. Ghost: text only.
 */
export function Button({ label, onPress, kind = 'primary', icon, disabled, style }: ButtonProps) {
  const primary = kind === 'primary';
  const fg = disabled ? colors.textTertiary : kind === 'ghost' ? colors.textSecondary : primary ? colors.textOnAccent : colors.textPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [
        s.button,
        kind !== 'ghost' && { backgroundColor: primary && !disabled ? colors.accent : colors.bgElevated },
        primary && !disabled && glow,
        { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        style,
      ]}>
      {icon && <Icon name={icon} size={16} color={fg} />}
      <Txt v="bodyMStrong" color={fg} style={{ fontFamily: fonts.bold, fontSize: 14, letterSpacing: 0.8 }}>{label.toUpperCase()}</Txt>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, size = 40 }: { icon: IconName; onPress?: () => void; label: string; size?: number }) {
  return (
    <Pressable accessibilityLabel={label} accessibilityRole="button" onPress={() => { tap(); onPress?.(); }} hitSlop={8}
      style={({ pressed }) => [{ width: size, height: size, borderRadius: radius.pill, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 }]}>
      <Icon name={icon} size={20} />
    </Pressable>
  );
}

// ---- Chip / Toggle / Input -----------------------------------------------------------
export function Chip({ label, selected, onPress, color = colors.accent }: { label: string; selected?: boolean; onPress?: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { tap(); onPress?.(); }}
      style={[s.chip, { backgroundColor: selected ? tint(color, 0.14) : colors.bgSurface, borderColor: selected ? color : colors.borderSubtle }]}>
      <Txt v="bodyMStrong" color={selected ? color : colors.textSecondary}>{label}</Txt>
    </Pressable>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => { tap(); onChange(!value); }}
      style={[s.toggle, { backgroundColor: value ? colors.accent : colors.bgRaised, alignItems: value ? 'flex-end' : 'flex-start' }]}>
      <View style={[s.knob, { backgroundColor: value ? colors.textOnAccent : colors.textSecondary }]} />
    </Pressable>
  );
}

export function Input({ label, value, onChangeText, placeholder, secure, multiline }: { label: string; value: string; onChangeText: (t: string) => void; placeholder?: string; secure?: boolean; multiline?: boolean }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt v="bodyS" color={colors.textSecondary}>{label}</Txt>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        secureTextEntry={secure}
        multiline={multiline}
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
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => [base, { opacity: pressed ? 0.85 : 1 }]}>
      {children}
    </Pressable>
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

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row between style={{ marginTop: 8 }}>
      <Txt v="headingM">{title}</Txt>
      {action && <Pressable hitSlop={8} onPress={onAction}><Txt v="bodyMStrong" color={colors.accent}>{action}</Txt></Pressable>}
    </Row>
  );
}

export function TopBar({ title, right }: { title?: string; right?: ReactNode }) {
  return (
    <Row between style={{ height: 56 }}>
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
    <View style={{ flex: 1, backgroundColor: colors.bgBase }}>
      {orbs ?? <><Orb size={560} color="#FFFFFF" opacity={0.07} style={{ top: -240, left: -160 }} /><Orb size={460} color="#FFFFFF" opacity={0.04} style={{ bottom: -180, right: -200 }} /></>}
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: gutter, paddingBottom: insets.bottom + bottom, gap: 16 }} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: gutter, paddingBottom: insets.bottom + bottom, gap: 16 }}>{children}</View>
      )}
      {footer && <View onLayout={(e) => setFooterH(e.nativeEvent.layout.height - insets.bottom)} style={[s.footer, { paddingBottom: insets.bottom + 16 }]}>{footer}</View>}
    </View>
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

/** The ASCEND falcon: wings raised in a V (rising), white head, diamond tail. */
export const FALCON_PATHS = {
  leftWing: 'M32 31 3 12l9 21 15 6z',
  rightWing: 'M32 31 61 12l-9 21-15 6z',
  tail: 'M27 39 32 59l5-20-5-8z',
  head: 'M32 17l4.5 7.5L32 31l-4.5-6.5z',
} as const;

export function Emblem({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="ASCEND falcon">
      <Defs>
        <LinearGradient id="emb" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor="#9C9C9C" />
        </LinearGradient>
      </Defs>
      <Path d={FALCON_PATHS.leftWing} fill="url(#emb)" />
      <Path d={FALCON_PATHS.rightWing} fill="url(#emb)" />
      <Path d={FALCON_PATHS.tail} fill="#BDBDBD" />
      <Path d={FALCON_PATHS.head} fill="#000000" stroke="#FFFFFF" strokeWidth={0.6} />
    </Svg>
  );
}

export function Pill({ label, color = colors.textSecondary, bg }: { label: string; color?: string; bg?: string }) {
  return (
    <View style={{ paddingHorizontal: 8, height: 24, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: bg ?? colors.bgElevated }}>
      <Txt v="hudS" color={color}>{label}</Txt>
    </View>
  );
}

export function Empty({ icon, title, body, action, onAction }: { icon: IconName; title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
      <IconTile icon={icon} color={colors.accent} size={48} />
      <Txt v="headingM" center>{title}</Txt>
      <Txt v="bodyM" color={colors.textSecondary} center>{body}</Txt>
      {action && <Button label={action} kind="secondary" onPress={onAction} style={{ marginTop: 6, alignSelf: 'stretch' }} />}
    </Card>
  );
}

const s = StyleSheet.create({
  button: { height: 54, borderRadius: radius.pill, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  toggle: { width: 48, height: 28, borderRadius: radius.pill, padding: 3, justifyContent: 'center' },
  knob: { width: 22, height: 22, borderRadius: 11 },
  input: { minHeight: 52, borderRadius: radius.pill, paddingHorizontal: 18, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder },
  card: { backgroundColor: colors.glassCard, borderRadius: radius.xxl, borderWidth: 1, borderColor: colors.glassBorder, padding: 16, gap: 12, ...soft },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24, paddingTop: 12, gap: 10, backgroundColor: colors.bgBase },
});

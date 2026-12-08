// ASCEND's one popup system. Every bottom sheet, confirmation and upgrade prompt is built from these
// pieces so they all share the same surface, spacing, motion, close button and dismissal rules:
//
//   <Sheet>        a bottom sheet: dimmed backdrop, panel rising from the bottom edge, grabber, an
//                  optional header (icon, eyebrow, title, one-line subtitle) and an always-visible close
//                  button. Backdrop tap, Android back and the close button all dismiss it, unless
//                  `locked` (while a payment or save is running). Fits phones from 320 px wide, stays
//                  inside the safe areas, never wider than 520 px, and lifts above the keyboard.
//   ask()          a confirmation as a promise: `if (await ask({...})) remove()`. One host for the whole
//                  app (<DialogHost/> in the root layout) replaces Alert.alert and window.confirm, so
//                  confirmations look like ASCEND on Android, iPhone and the web.
//
// Motion: 240 ms ease-out in, 160 ms ease-in out, no springs or bounce. Reduce Motion: no movement.
import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { Icon, type IconName } from '@/components/icon';
import { Button, tap, Txt } from '@/components/ui';
import { colors, gutter, radius, tint } from '@/theme';
import { duration } from '@/theme/motion';

export type SheetTone = 'steel' | 'danger' | 'gold' | 'success';
const TONE: Record<SheetTone, string> = { steel: colors.steel, danger: colors.danger, gold: colors.gold, success: colors.success };

function useKeyboardInset() {
  const [h, setH] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setH(e.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setH(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return h;
}

/** Round icon badge used at the top of sheets and dialogs. Quiet: tinted fill, hairline ring, no glow. */
export function SheetIcon({ icon, tone = 'steel', size = 48 }: { icon: IconName; tone?: SheetTone; size?: number }) {
  const c = TONE[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint(c, 0.1), borderWidth: 1, borderColor: tint(c, 0.28), alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={Math.round(size * 0.42)} color={c} />
    </View>
  );
}

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  children?: ReactNode;
  /** Pinned under the content (primary action, secondary link, fine print). Never scrolls away. */
  footer?: ReactNode;
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  icon?: IconName;
  tone?: SheetTone;
  /** Centre the header (dialogs, upgrade prompts). Lists and forms read better left-aligned. */
  center?: boolean;
  /** While true, nothing dismisses the sheet (a payment or save is in flight). */
  locked?: boolean;
  /** Hide the × (action menus, where every row closes the sheet anyway). */
  hideClose?: boolean;
  /** Largest share of the screen height the panel may take. */
  maxHeight?: number;
  /** Content padding; 0 for edge-to-edge content such as a hero image. */
  padded?: boolean;
  accessibilityLabel?: string;
};

export function Sheet({ visible, onClose, children, footer, title, subtitle, eyebrow, icon, tone = 'steel', center, locked, hideClose, maxHeight = 0.9, padded = true, accessibilityLabel }: SheetProps) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const kb = useKeyboardInset();
  const [mounted, setMounted] = useState(visible);
  const p = useSharedValue(0);
  if (visible && !mounted) setMounted(true); // open: mount first, then animate in

  useEffect(() => {
    if (visible) {
      p.value = withTiming(1, { duration: reduce ? 0 : duration.base, easing: Easing.bezier(0, 0, 0, 1) });
    } else if (mounted) {
      p.value = withTiming(0, { duration: reduce ? 0 : duration.fast, easing: Easing.bezier(0.3, 0, 1, 1) }, (done) => { if (done) runOnJS(setMounted)(false); });
    }
  }, [visible, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  const backdrop = useAnimatedStyle(() => ({ opacity: p.value }));
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.value) * 48 }], opacity: Math.min(1, p.value * 1.6) }));

  if (!mounted) return null;
  const dismiss = () => { if (locked) return; tap(); onClose(); };
  const panelW = Math.min(width, 520);
  const header = !!(title || icon || eyebrow);

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay }, backdrop]}>
        <Pressable style={{ flex: 1 }} onPress={dismiss} accessibilityRole="button" accessibilityLabel="Close" importantForAccessibility="no" />
      </Animated.View>
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingTop: insets.top + 24, paddingBottom: Platform.OS === 'ios' ? kb : 0 }}>
        <Animated.View accessibilityViewIsModal accessibilityLabel={accessibilityLabel ?? title}
          style={[{
            width: panelW, maxHeight: height * maxHeight - insets.top,
            backgroundColor: colors.bgSurface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
            borderWidth: 1, borderBottomWidth: 0, borderColor: colors.glassBorder, overflow: 'hidden',
          }, panel]}>
          {/* A 1 px steel hairline along the top edge: the only accent on the surface. */}
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 40, right: 40, height: 1, backgroundColor: tint(colors.steel, 0.35) }} />
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginTop: 8 }} />
          {!hideClose && (
            <Pressable onPress={dismiss} disabled={locked} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close"
              style={({ pressed }) => ({ position: 'absolute', top: 12, right: 12, zIndex: 3, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.bgRaised : colors.bgElevated, opacity: locked ? 0.4 : 1 })}>
              <Icon name="x" size={16} color={colors.textSecondary} />
            </Pressable>
          )}
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: padded ? gutter : 0, paddingTop: header ? 20 : 12, paddingBottom: footer ? 8 : insets.bottom + 20, gap: 16 }}>
            {header && (
              <View style={{ gap: 6, alignItems: center ? 'center' : 'flex-start', paddingRight: center || hideClose ? 0 : 40, paddingHorizontal: padded ? 0 : gutter }}>
                {icon && <View style={{ marginBottom: 6 }}><SheetIcon icon={icon} tone={tone} /></View>}
                {eyebrow && <Txt v="hudS" color={TONE[tone]} center={center}>{eyebrow.toUpperCase()}</Txt>}
                {title && <Txt v="headingL" center={center} accessibilityRole="header">{title}</Txt>}
                {subtitle && <Txt v="bodyM" color={colors.textSecondary} center={center} style={{ maxWidth: 400 }}>{subtitle}</Txt>}
              </View>
            )}
            {children}
          </ScrollView>
          {footer && (
            <View style={{ paddingHorizontal: gutter, paddingTop: 12, paddingBottom: insets.bottom + 14, gap: 8, borderTopWidth: 1, borderTopColor: colors.borderSubtle, backgroundColor: colors.bgSurface }}>
              {footer}
            </View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

/** A tappable row inside a sheet (menus). */
export function SheetRow({ icon, label, hint, danger, onPress }: { icon?: IconName; label: string; hint?: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 12, borderRadius: radius.lg, backgroundColor: pressed ? colors.bgElevated : 'transparent' })}>
      {icon && <Icon name={icon} size={18} color={danger ? colors.danger : colors.textSecondary} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="bodyL" color={danger ? colors.danger : colors.textPrimary} numberOfLines={1}>{label}</Txt>
        {hint && <Txt v="caption" color={colors.textTertiary} numberOfLines={2}>{hint}</Txt>}
      </View>
    </Pressable>
  );
}

// ---- Confirmations -----------------------------------------------------------------------------

export type AskOptions = {
  title: string;
  body?: string;
  /** Label of the confirming button ("Delete", "Clear"). */
  confirm: string;
  cancel?: string;
  /** A red confirm button and a warning icon: for anything that removes data. */
  destructive?: boolean;
  icon?: IconName;
};
type Pending = AskOptions & { resolve: (ok: boolean) => void };

const useDialogs = create<{ current: Pending | null; queue: Pending[] }>(() => ({ current: null, queue: [] }));

/** Ask the person to confirm. Resolves true only when they tap the confirm button. */
export function ask(opts: AskOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const item = { ...opts, resolve };
    useDialogs.setState((s) => (s.current ? { queue: [...s.queue, item] } : { current: item }));
  });
}

/** Mount once, in the root layout. */
export function DialogHost() {
  const current = useDialogs((s) => s.current);
  // Keep the last dialog's text on screen while it animates out.
  const [shown, setShown] = useState<Pending | null>(null);
  if (current && current !== shown) setShown(current);
  const settle = (ok: boolean) => {
    const c = useDialogs.getState().current;
    if (!c) return;
    useDialogs.setState((s) => ({ current: s.queue[0] ?? null, queue: s.queue.slice(1) }));
    c.resolve(ok);
  };
  const d = current ?? shown;
  if (!d) return null;
  return (
    <Sheet visible={!!current} onClose={() => settle(false)} center title={d.title} subtitle={d.body}
      icon={d.icon ?? (d.destructive ? 'trash' : undefined)} tone={d.destructive ? 'danger' : 'steel'}
      footer={
        <>
          <DangerAwareButton label={d.confirm} destructive={d.destructive} onPress={() => settle(true)} />
          <Button label={d.cancel ?? 'Cancel'} kind="ghost" onPress={() => settle(false)} />
        </>
      } />
  );
}

function DangerAwareButton({ label, destructive, onPress }: { label: string; destructive?: boolean; onPress: () => void }) {
  if (!destructive) return <Button label={label} onPress={onPress} />;
  return <Button label={label} kind="secondary" onPress={onPress} style={{ backgroundColor: tint(colors.danger, 0.14), borderColor: tint(colors.danger, 0.4) }} />;
}

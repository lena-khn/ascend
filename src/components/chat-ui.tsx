import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Platform, Pressable, ScrollView, TextInput, View, type KeyboardEvent, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { Button, Chip, tap, Txt } from '@/components/ui';
import { colors, radius, type } from '@/theme';

/** Reactions are stored by name; shown as icons (the design uses no emoji as icons). */
export const REACTIONS: { id: string; icon: IconName; label: string }[] = [
  { id: 'fire', icon: 'flame', label: 'Fire' }, { id: 'strong', icon: 'dumbbell', label: 'Strong' }, { id: 'clap', icon: 'star', label: 'Well done' },
  { id: 'heart', icon: 'heart', label: 'Love' }, { id: 'laugh', icon: 'smile', label: 'Funny' }, { id: 'eyes', icon: 'eye', label: 'Seen' },
];
export const reactionIcon = (id: string): IconName => REACTIONS.find((r) => r.id === id)?.icon ?? 'star';
export const reactionLabel = (id: string) => REACTIONS.find((r) => r.id === id)?.label ?? id;

/**
 * Keyboard height, so chat composers sit right above the keyboard on both platforms. (Android is
 * edge-to-edge, where KeyboardAvoidingView doesn't reliably resize; this works the same everywhere.)
 */
export function useKeyboardHeight() {
  const [h, setH] = useState(0);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(show, (e: KeyboardEvent) => setH(e.endCoordinates.height));
    const b = Keyboard.addListener(hide, () => setH(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  return h;
}

/** Message composer: grows to 5 lines, Send on the right, optional attach button and a context bar (reply/edit). */
export function Composer({ value, onChange, onSend, placeholder, onAttach, context, onCancelContext, disabled, maxLength = 2000, onTyping }: {
  value: string; onChange: (t: string) => void; onSend: () => void; placeholder: string; onAttach?: () => void; context?: string | null; onCancelContext?: () => void; disabled?: boolean; maxLength?: number; onTyping?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const input = useRef<TextInputInstance>(null);
  useEffect(() => { if (context) input.current?.focus(); }, [context]);
  const can = !!value.trim() && !disabled;
  return (
    <View style={{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: (kb > 0 ? kb : insets.bottom) + 8, borderTopWidth: 1, borderTopColor: colors.glassBorder, backgroundColor: colors.bgBase, gap: 6 }}>
      {context ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 }}>
          <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.accent }} />
          <Txt v="bodyS" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>{context}</Txt>
          <Pressable accessibilityLabel="Cancel" hitSlop={10} onPress={onCancelContext}><Icon name="x" size={16} color={colors.textTertiary} /></Pressable>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        {onAttach && (
          <Pressable accessibilityLabel="Attach a photo" hitSlop={6} onPress={() => { tap(); onAttach(); }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated }}>
            <Icon name="image" size={18} color={colors.textSecondary} />
          </Pressable>
        )}
        <TextInput maxFontSizeMultiplier={1.3}
          ref={input}
          value={value}
          onChangeText={(t) => { onChange(t); onTyping?.(); }}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          multiline
          maxLength={maxLength}
          editable={!disabled}
          accessibilityLabel={placeholder}
          style={[type.bodyL, { flex: 1, minHeight: 40, maxHeight: 120, color: colors.textPrimary, paddingHorizontal: 14, paddingTop: Platform.OS === 'ios' ? 10 : 8, paddingBottom: Platform.OS === 'ios' ? 10 : 8, borderRadius: 20, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, textAlignVertical: 'center' }]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!can} onPress={() => { tap(); onSend(); }}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: can ? colors.accent : colors.bgElevated }}>
          <Icon name="send" size={18} color={can ? colors.textOnAccent : colors.textTertiary} />
        </Pressable>
      </View>
    </View>
  );
}

/** Bottom sheet of actions (long-press menus). */
export function ActionSheet({ visible, onClose, title, actions, header }: { visible: boolean; onClose: () => void; title?: string; header?: ReactNode; actions: { icon?: IconName; label: string; onPress: () => void; danger?: boolean }[] }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: colors.bgSurface, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, padding: 16, paddingBottom: insets.bottom + 16, gap: 4, borderWidth: 1, borderColor: colors.glassBorder }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: 8 }} />
          {header}
          {title ? <Txt v="bodyS" color={colors.textTertiary} style={{ paddingHorizontal: 8, paddingBottom: 6 }} numberOfLines={2}>{title}</Txt> : null}
          {actions.map((a) => (
            <Pressable key={a.label} accessibilityRole="button" onPress={() => { tap(); onClose(); a.onPress(); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 8, borderRadius: radius.md, backgroundColor: pressed ? colors.bgElevated : 'transparent' })}>
              {a.icon && <Icon name={a.icon} size={18} color={a.danger ? colors.danger : colors.textSecondary} />}
              <Txt v="bodyL" color={a.danger ? colors.danger : colors.textPrimary}>{a.label}</Txt>
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Edit a piece of your own text (post, reply). Shows the server's error (e.g. spam rules) inline. */
export function EditTextSheet({ visible, onClose, initial, title = 'Edit', maxLength = 500, onSave }: { visible: boolean; onClose: () => void; initial: string; title?: string; maxLength?: number; onSave: (text: string) => Promise<void> }) {
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>{visible && <EditTextForm onClose={onClose} initial={initial} title={title} maxLength={maxLength} onSave={onSave} />}</Modal>;
}
function EditTextForm({ onClose, initial, title, maxLength, onSave }: { onClose: () => void; initial: string; title: string; maxLength: number; onSave: (text: string) => Promise<void> }) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    if (!text.trim()) { setErr('It can’t be empty.'); return; }
    setBusy(true); setErr(null);
    try { await onSave(text.trim()); onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end', paddingBottom: Platform.OS === 'ios' ? kb : 0 }}>
      <Pressable onPress={() => {}} style={{ backgroundColor: colors.bgSurface, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, padding: 16, paddingBottom: insets.bottom + 16, gap: 12, borderWidth: 1, borderColor: colors.glassBorder }}>
        <Txt v="headingM">{title}</Txt>
        <TextInput maxFontSizeMultiplier={1.3} value={text} onChangeText={setText} multiline autoFocus maxLength={maxLength} accessibilityLabel={title}
          style={[type.bodyL, { minHeight: 96, maxHeight: 220, color: colors.textPrimary, backgroundColor: colors.bgElevated, borderRadius: radius.lg, padding: 12, textAlignVertical: 'top' }]} placeholderTextColor={colors.textTertiary} />
        <Txt v="caption" color={colors.textTertiary} style={{ textAlign: 'right' }}>{text.length}/{maxLength}</Txt>
        {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
        <Button label={busy ? 'Saving…' : 'Save'} disabled={busy || text.trim() === initial.trim()} onPress={save} />
        <Button label="Cancel" kind="ghost" onPress={onClose} />
      </Pressable>
    </Pressable>
  );
}

const REASONS = ['Harassment or bullying', 'Spam or scam', 'Hate or discrimination', 'Impersonation', 'Sexual content', 'Self-harm concern', 'Something else'];

/**
 * Report flow. For encrypted chats the server can't see messages, so the person reporting decides
 * whether to include the decrypted text with the report (off by default, clearly explained).
 */
type ReportProps = { visible: boolean; onClose: () => void; onSubmit: (reason: string, content: string | null) => Promise<void>; encryptedText?: string | null };
export function ReportSheet(props: ReportProps) {
  // A fresh form each time the sheet opens.
  return <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>{props.visible && <ReportForm {...props} />}</Modal>;
}
function ReportForm({ onClose, onSubmit, encryptedText }: ReportProps) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<string | null>(null);
  const [include, setInclude] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'done' | string>('idle');
  return (
    <>
      <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }}>
        <View style={{ maxHeight: '85%', backgroundColor: colors.bgSurface, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, borderWidth: 1, borderColor: colors.glassBorder }}>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 20, gap: 14 }}>
            <Txt v="headingL">Report</Txt>
            {state === 'done' ? (
              <>
                <Txt v="bodyM" color={colors.textSecondary}>Thanks. A moderator will review it. You can also block this person so they can’t contact you.</Txt>
                <Button label="Done" onPress={onClose} />
              </>
            ) : (
              <>
                <Txt v="bodyS" color={colors.textSecondary}>What’s wrong? Reports are private — the person isn’t told who reported them.</Txt>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{REASONS.map((r) => <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />)}</View>
                {encryptedText != null && (
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: include }} onPress={() => setInclude(!include)} style={{ flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: include ? colors.accent : colors.glassBorder, backgroundColor: colors.glassCard }}>
                    <Icon name={include ? 'check' : 'lock'} size={18} color={include ? colors.accent : colors.textTertiary} />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Txt v="bodyMStrong">Include this message’s text</Txt>
                      <Txt v="bodyS" color={colors.textTertiary}>This chat is end-to-end encrypted, so moderators can’t see it. If you include it, the text below is sent to moderators with your report.</Txt>
                      {include && <Txt v="bodyS" color={colors.textSecondary} numberOfLines={4}>“{encryptedText}”</Txt>}
                    </View>
                  </Pressable>
                )}
                {state !== 'idle' && state !== 'sending' && <Txt v="bodyS" color={colors.danger}>{state}</Txt>}
                <Button label={state === 'sending' ? 'Sending…' : 'Send report'} disabled={!reason || state === 'sending'} onPress={async () => {
                  setState('sending');
                  try { await onSubmit(reason!, include ? encryptedText ?? null : null); setState('done'); } catch (e) { setState((e as Error).message); }
                }} />
                <Button label="Cancel" kind="ghost" onPress={onClose} />
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </>
  );
}

/** Small "End-to-end encrypted" label (lock icon) used in chats. */
export function E2EEBadge({ onPress }: { onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="About encryption" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
      <Icon name="lock" size={12} color={colors.textSecondary} />
      <Txt v="caption" color={colors.textSecondary}>End-to-end encrypted · not yet independently audited</Txt>
    </Pressable>
  );
}

export function timeOf(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
export function dayLabel(iso: string) {
  const d = new Date(iso), now = new Date();
  const diff = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

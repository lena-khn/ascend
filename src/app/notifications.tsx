import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { IconButton, Row, Screen, tap, TopBar, Txt } from '@/components/ui';
import { addDays, dateKey } from '@/lib/dates';
import { CAT_LABEL } from '@/lib/notify';
import { useApp, type Noti, type NotiCat } from '@/store/app';
import { colors, radius } from '@/theme';

const CATS: ('all' | NotiCat)[] = ['all', 'tasks', 'streaks', 'motivation', 'progress', 'community', 'rankings', 'premium'];
const ICON: Record<NotiCat, IconName> = { tasks: 'check', streaks: 'flame', motivation: 'sun', progress: 'chart', community: 'users', rankings: 'trophy', premium: 'crown' };

function when(t: number) {
  const d = new Date(t);
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  if (dateKey(d) === dateKey()) return d.toTimeString().slice(0, 5);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
function bucket(t: number) {
  const k = dateKey(new Date(t));
  return k === dateKey() ? 'Today' : k === addDays(dateKey(), -1) ? 'Yesterday' : 'Earlier';
}

function Item({ n }: { n: Noti }) {
  const s = useApp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${n.read ? '' : 'Unread. '}${n.title}. ${n.body}`} onPress={() => { tap(); s.markRead(n.id); router.push(n.href as never); }}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.borderSubtle, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={ICON[n.cat]} size={16} color={n.read ? colors.textTertiary : colors.textPrimary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Row between style={{ alignItems: 'flex-start' }}>
          <Txt v="bodyMStrong" color={n.read ? colors.textSecondary : colors.textPrimary} style={{ flex: 1 }} numberOfLines={2}>{n.title}{n.count && n.count > 1 ? <Txt v="bodyS" color={colors.textTertiary}>  ×{n.count}</Txt> : null}</Txt>
          <Txt v="caption" color={colors.textTertiary}>{when(n.at)}</Txt>
        </Row>
        <Txt v="bodyS" color={colors.textSecondary} numberOfLines={3}>{n.body}</Txt>
      </View>
      <View style={{ width: 8, alignItems: 'center', paddingTop: 6 }}>
        {!n.read && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent }} />}
      </View>
    </Pressable>
  );
}

/** Category filter: icon, label and a small unread badge. Selected is solid white, like ASCEND's primary buttons. */
function FilterChip({ label, icon, count, selected, onPress }: { label: string; icon: IconName; count: number; selected: boolean; onPress: () => void }) {
  const fg = selected ? colors.textOnAccent : colors.textSecondary;
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={`${label}${count ? `, ${count} unread` : ''}`} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingLeft: 12, paddingRight: count ? 6 : 14, borderRadius: radius.pill, borderWidth: 1,
        backgroundColor: selected ? colors.accent : colors.bgSurface, borderColor: selected ? colors.accent : colors.borderSubtle, opacity: pressed ? 0.75 : 1 })}>
      <Icon name={icon} size={14} color={fg} />
      <Txt v="bodyMStrong" color={selected ? colors.textOnAccent : colors.textPrimary} numberOfLines={1} maxFontSizeMultiplier={1.2}>{label}</Txt>
      {count > 0 && (
        <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.textOnAccent : colors.bgRaised }}>
          <Txt v="caption" color={selected ? colors.accent : colors.textPrimary} maxFontSizeMultiplier={1.1} style={{ fontVariant: ['tabular-nums'] }}>{count > 99 ? '99+' : count}</Txt>
        </View>
      )}
    </Pressable>
  );
}

/** Small secondary action (mark read, clear). */
function ActionPill({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const fg = disabled ? colors.textTertiary : colors.textPrimary;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} hitSlop={6} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.bgElevated, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={13} color={fg} />
      <Txt v="bodyS" color={fg} numberOfLines={1} maxFontSizeMultiplier={1.2}>{label}</Txt>
    </Pressable>
  );
}

/** The notification centre: everything the app has told you, by category, newest first. */
export default function NotificationCentre() {
  const s = useApp();
  const [cat, setCat] = useState<'all' | NotiCat>('all');
  const [now] = useState(() => Date.now());
  const list = s.inbox.filter((n) => cat === 'all' || n.cat === cat);
  const unread = (c: 'all' | NotiCat) => s.inbox.filter((n) => !n.read && (c === 'all' || n.cat === c)).length;
  const groups = ['Today', 'Yesterday', 'Earlier'].map((g) => ({ g, items: list.filter((n) => bucket(n.at) === g) })).filter((x) => x.items.length);
  const paused = s.notif.pausedUntil && s.notif.pausedUntil > now;

  const clear = () => {
    const run = () => s.clearInbox();
    if (Platform.OS === 'web') { if (window.confirm('Clear all notifications?')) run(); return; }
    Alert.alert('Clear all notifications?', 'This only clears the history in the app.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Clear', style: 'destructive', onPress: run }]);
  };

  return (
    <Screen>
      <TopBar title="Notifications" right={<IconButton icon="settings" label="Notification settings" onPress={() => router.push('/notification-settings' as never)} />} />

      {paused && (
        <Pressable onPress={() => router.push('/notification-settings' as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.lg, backgroundColor: colors.bgElevated }}>
          <Icon name="pause" size={16} color={colors.textSecondary} />
          <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>Reminders paused until {new Date(s.notif.pausedUntil!).toLocaleString('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</Txt>
          <Txt v="bodyS">Change</Txt>
        </Pressable>
      )}

      {/* Only categories that have something in them (plus the one you're on), so the row stays short. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {CATS.filter((c) => c === 'all' || c === cat || s.inbox.some((n) => n.cat === c)).map((c) => (
          <FilterChip key={c} label={c === 'all' ? 'All' : CAT_LABEL[c]} icon={c === 'all' ? 'bell' : ICON[c]} count={unread(c)} selected={cat === c} onPress={() => setCat(c)} />
        ))}
      </ScrollView>

      {list.length > 0 && (
        <Row between>
          <Txt v="bodyS" color={colors.textTertiary}>{unread(cat) ? `${unread(cat)} unread` : 'All read'}</Txt>
          <Row gap={8}>
            <ActionPill icon="check" label="Mark all read" disabled={!unread(cat)} onPress={() => s.markAllRead(cat === 'all' ? undefined : cat)} />
            <ActionPill icon="trash" label="Clear" onPress={clear} />
          </Row>
        </Row>
      )}

      {groups.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 60 }}>
          <Icon name="bell" size={28} color={colors.textTertiary} />
          <Txt v="headingS">You’re all caught up</Txt>
          <Txt v="bodyS" color={colors.textSecondary} center>Reminders, milestones and messages{cat !== 'all' ? ` in ${CAT_LABEL[cat].toLowerCase()}` : ''} will show up here.</Txt>
        </View>
      ) : groups.map(({ g, items }) => (
        <View key={g}>
          <Txt v="hudS" color={colors.textTertiary} style={{ marginBottom: 2 }}>{g.toUpperCase()}</Txt>
          {items.map((n) => <Item key={n.id} n={n} />)}
        </View>
      ))}
    </Screen>
  );
}

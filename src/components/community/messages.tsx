import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyPanel, PrivacyNote } from '@/components/community/empty';
import { Icon } from '@/components/icon';
import { Loading, PlayerAvatar, Segmented } from '@/components/social';
import { Button, Input, Row, tap, Txt } from '@/components/ui';
import * as chat from '@/lib/chat';
import { ensureDevice } from '@/lib/e2ee';
import { ago, fetchFriends, useLoad } from '@/lib/social';
import { colors, radius } from '@/theme';

/** Inbox: chats (live), message requests from non-friends, and new group chats. */
export function Inbox({ me }: { me: string }) {
  const [tab, setTab] = useState<'chats' | 'requests'>('chats');
  const [creating, setCreating] = useState(false);
  const inbox = useLoad(() => chat.inbox(me), [me]);
  const friends = useLoad(fetchFriends, [me]);
  const [pick, setPick] = useState<string[]>([]);
  const [groupName, setGroupName] = useState('');
  const [err, setErr] = useState<string | null>(null);

  // Make sure this device can receive encrypted messages, and refresh when anything arrives.
  useEffect(() => { ensureDevice(me).catch((e: Error) => setErr(`Encryption setup: ${e.message}`)); }, [me]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const stop = chat.liveInbox(me, () => { if (t) clearTimeout(t); t = setTimeout(() => inbox.reload(), 400); });
    return () => { stop(); if (t) clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  const view = creating ? 'group' : tab;
  const rows = (inbox.data ?? []).filter((r) => (tab === 'requests' ? r.status === 'request' : r.status === 'active'));
  const requests = (inbox.data ?? []).filter((r) => r.status === 'request').length;
  const accepted = (friends.data ?? []).filter((f) => f.status === 'accepted');

  return (
    <>
      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <Segmented items={[{ id: 'chats', label: 'Chats' }, { id: 'requests', label: requests ? `Requests ${requests}` : 'Requests' }] as const} value={tab} onChange={(t) => { setCreating(false); setTab(t); }} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={creating ? 'Close new group' : 'New group chat'} onPress={() => { tap(); setCreating(!creating); }}
          style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: creating ? colors.accent : 'rgba(255,255,255,0.06)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)', opacity: pressed ? 0.8 : 1 })}>
          <Icon name={creating ? 'x' : 'plus'} size={18} color={creating ? colors.textOnAccent : colors.textPrimary} />
        </Pressable>
      </Row>
      {err && <Txt v="bodyS" color={colors.danger} center>{err}</Txt>}
      {view === 'group' ? (
        <>
          <Txt v="headingM">New group</Txt>
          <Input label="Group name" value={groupName} onChangeText={setGroupName} placeholder="Morning run crew" />
          <Txt v="bodyS" color={colors.textSecondary}>Pick friends (up to 49). You’ll be the owner and can make others admins.</Txt>
          <View style={styles.list}>
            {accepted.map((f, i) => {
              const on = pick.includes(f.id);
              return (
                <Pressable key={f.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={f.name} onPress={() => { tap(); setPick(on ? pick.filter((x) => x !== f.id) : [...pick, f.id]); }}
                  style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && { backgroundColor: colors.bgElevated }]}>
                  <PlayerAvatar name={f.name} crest={f.crest} size={40} hideLevel userId={f.id} />
                  <Txt v="bodyMStrong" style={{ flex: 1 }} numberOfLines={1}>{f.name}</Txt>
                  <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 1.5, borderColor: colors.borderStrong, backgroundColor: on ? colors.steel : 'transparent' }}>
                    {on && <Icon name="check" size={14} color={colors.textOnAccent} strokeWidth={3} />}
                  </View>
                </Pressable>
              );
            })}
          </View>
          {!friends.loading && accepted.length === 0 && <Txt v="bodyS" color={colors.textTertiary}>Add friends first — group chats are for people you know.</Txt>}
          <Button label={`Create group${pick.length ? ` (${pick.length + 1})` : ''}`} disabled={pick.length < 1 || !groupName.trim()} onPress={async () => {
            try { setErr(null); const c = await chat.createGroup(groupName.trim(), pick); setPick([]); setGroupName(''); setCreating(false); router.push(`/dm/${c}` as never); } catch (e) { setErr((e as Error).message); }
          }} />
        </>
      ) : inbox.loading ? <Loading /> : inbox.error ? <Loading error={inbox.error} /> : rows.length === 0 ? (
        tab === 'requests'
          ? <EmptyPanel icon="shield" title="No message requests" body="Messages from people who aren’t your friends wait here until you accept them." />
          : <EmptyPanel icon="message" title="No chats yet" body="Message a friend from their profile, or bring a few friends together in a group."
              secondary={{ label: 'Find friends', icon: 'users', onPress: () => router.setParams({ s: 'discover' } as never) }} primary={{ label: 'New group', icon: 'plus', onPress: () => setCreating(true) }} />
      ) : (
        <View style={styles.list}>
          {rows.map((r, i) => {
            const title = r.is_group ? r.name ?? 'Group' : r.other_name || 'Player';
            const unread = r.unread > 0 && !r.muted;
            return (
              <Pressable key={r.conversation_id} accessibilityRole="button" accessibilityLabel={`${title}${r.unread ? `, ${r.unread} unread` : ''}. ${r.preview}`} onPress={() => { tap(); router.push(`/dm/${r.conversation_id}` as never); }}
                style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && { backgroundColor: colors.bgElevated }]}>
                <PlayerAvatar name={title} size={48} active={r.is_group ? null : r.other_last_active} hideLevel userId={r.is_group ? null : r.other_id} groupPhoto={r.is_group ? r.avatar_path : null} isGroup={r.is_group} />
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Row between gap={8}>
                    <Row gap={6} style={{ flexShrink: 1 }}>
                      <Txt v={unread ? 'headingS' : 'bodyMStrong'} numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Txt>
                      {r.is_group && <Txt v="caption" color={colors.textTertiary}>{r.members}</Txt>}
                      {r.muted && <Icon name="bell" size={11} color={colors.textTertiary} />}
                    </Row>
                    <Txt v="caption" color={unread ? colors.steel : colors.textTertiary}>{ago(r.last_at)}</Txt>
                  </Row>
                  <Row between gap={8}>
                    <Txt v="bodyS" color={unread ? colors.textSecondary : colors.textTertiary} numberOfLines={1} style={{ flex: 1 }}>{r.preview}</Txt>
                    {r.unread > 0 && (
                      <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: r.muted ? colors.bgRaised : colors.steel, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                        <Txt v="caption" allowFontScaling={false} color={r.muted ? colors.textSecondary : colors.textOnAccent} style={{ fontVariant: ['tabular-nums'] }}>{r.unread > 99 ? '99+' : r.unread}</Txt>
                      </View>
                    )}
                  </Row>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      <PrivacyNote text="Private chats are end-to-end encrypted. Choose who can message you in" link="Privacy" onLink={() => router.push('/public-profile' as never)} />
    </>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 72 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderStrong, marginLeft: 0 },
});

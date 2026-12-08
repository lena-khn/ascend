import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { EmptyPanel, PrivacyNote } from '@/components/community/empty';
import { Icon } from '@/components/icon';
import { Loading, PlayerAvatar } from '@/components/social';
import { Button, Input, Row, tap, Txt } from '@/components/ui';
import * as chat from '@/lib/chat';
import { ensureDevice } from '@/lib/e2ee';
import { ago, fetchFriends, isOnline, useLoad, type Friend } from '@/lib/social';
import { colors, radius, type } from '@/theme';

/**
 * Messages, laid out the way people already know from Instagram: search and a "new message" button
 * at the top, your friends in a row (tap a face to chat), then "Messages" and "Requests" as plain text
 * tabs, and one row per chat: picture, name, last message · time, unread dot. Real data only.
 */
export function Inbox({ me }: { me: string }) {
  const [tab, setTab] = useState<'chats' | 'requests'>('chats');
  const [compose, setCompose] = useState(false);
  const [q, setQ] = useState('');
  const [opening, setOpening] = useState<string | null>(null);
  const inbox = useLoad(() => chat.inbox(me), [me]);
  const friends = useLoad(fetchFriends, [me]);
  const [err, setErr] = useState<string | null>(null);

  // Make sure this device can receive encrypted messages, and refresh when anything arrives.
  useEffect(() => { ensureDevice(me).catch((e: Error) => setErr(`Encryption setup: ${e.message}`)); }, [me]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const stop = chat.liveInbox(me, () => { if (t) clearTimeout(t); t = setTimeout(() => inbox.reload(), 400); });
    return () => { stop(); if (t) clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  const accepted = (friends.data ?? []).filter((f) => f.status === 'accepted')
    .sort((a, b) => Number(isOnline(b.last_active)) - Number(isOnline(a.last_active)) || (b.last_active ?? '').localeCompare(a.last_active ?? ''));
  const requests = (inbox.data ?? []).filter((r) => r.status === 'request');
  const term = q.trim().toLowerCase();
  const titleOf = (r: chat.InboxItem) => (r.is_group ? r.name ?? 'Group' : r.other_name || 'Player');
  const rows = (inbox.data ?? []).filter((r) => (tab === 'requests' ? r.status === 'request' : r.status === 'active') && (!term || titleOf(r).toLowerCase().includes(term)));
  const open = async (f: Friend) => {
    tap(); setOpening(f.id);
    try { router.push(`/dm/${await chat.startDirect(f.id)}` as never); } catch (e) { setErr((e as Error).message); }
    setOpening(null);
  };

  if (compose) return <Compose me={me} friends={accepted} onClose={() => setCompose(false)} />;

  return (
    <>
      <Row gap={10}>
        <View style={s.search}>
          <Icon name="search" size={16} color={colors.textTertiary} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search" placeholderTextColor={colors.textTertiary} accessibilityLabel="Search chats" maxFontSizeMultiplier={1.3}
            style={[type.bodyM, { flex: 1, minWidth: 0, color: colors.textPrimary, paddingVertical: 0 }]} />
          {!!q && <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setQ('')}><Icon name="x" size={15} color={colors.textTertiary} /></Pressable>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="New message" onPress={() => { tap(); setCompose(true); }}
          style={({ pressed }) => [s.iconBtn, pressed && { opacity: 0.7 }]}>
          <Icon name="edit" size={19} />
        </Pressable>
      </Row>

      {/* Friends, one tap from a chat (online first). */}
      {accepted.length > 0 && !term && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingRight: 8 }} style={{ marginHorizontal: -2, flexGrow: 0 }}>
          {accepted.slice(0, 20).map((f) => (
            <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`Message ${f.name}`} disabled={opening === f.id} onPress={() => open(f)} style={{ width: 64, alignItems: 'center', gap: 6 }}>
              <PlayerAvatar name={f.name} size={60} userId={f.id} active={f.last_active} hideLevel />
              {opening === f.id ? <ActivityIndicator size="small" color={colors.textTertiary} /> : <Txt v="caption" numberOfLines={1} color={colors.textSecondary}>{f.name.split(' ')[0] || 'Friend'}</Txt>}
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 22, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong }}>
        {([['chats', 'Messages'], ['requests', requests.length ? `Requests (${requests.length})` : 'Requests']] as const).map(([id, label]) => {
          const on = tab === id;
          return (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { tap(); setTab(id); }} style={{ paddingVertical: 10, borderBottomWidth: 2, borderColor: on ? colors.textPrimary : 'transparent', marginBottom: -StyleSheet.hairlineWidth }}>
              <Txt v="bodyMStrong" color={on ? colors.textPrimary : colors.textTertiary}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>

      {err && <Txt v="bodyS" color={colors.danger} center>{err}</Txt>}
      {inbox.loading ? <Loading /> : inbox.error ? <Loading error={inbox.error} /> : rows.length === 0 ? (
        term ? <Txt v="bodyS" color={colors.textTertiary} center>No chats match “{q.trim()}”.</Txt>
          : tab === 'requests'
            ? <EmptyPanel icon="shield" title="No message requests" body="Messages from people who aren’t your friends wait here until you accept them." />
            : accepted.length > 0
              ? <EmptyPanel icon="message" title="Your messages" body="Send a private message to a friend, or start a group." primary={{ label: 'Send message', icon: 'send', onPress: () => setCompose(true) }} />
              : <EmptyPanel icon="message" title="Your messages" body="No conversations yet. Find someone in the community and say hello." primary={{ label: 'Find people', icon: 'users', onPress: () => router.setParams({ s: 'discover' } as never) }} />
      ) : (
        <View style={{ marginHorizontal: -4 }}>
          {rows.map((r) => {
            const title = titleOf(r);
            const unread = r.unread > 0 && !r.muted;
            return (
              <Pressable key={r.conversation_id} accessibilityRole="button" accessibilityLabel={`${title}${r.unread ? `, ${r.unread} unread` : ''}. ${r.preview}`} onPress={() => { tap(); router.push(`/dm/${r.conversation_id}` as never); }}
                style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.bgElevated }]}>
                <PlayerAvatar name={title} size={56} active={r.is_group ? null : r.other_last_active} hideLevel userId={r.is_group ? null : r.other_id} groupPhoto={r.is_group ? r.avatar_path : null} isGroup={r.is_group} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Row gap={6}>
                    <Txt v={unread ? 'headingS' : 'bodyMStrong'} numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Txt>
                    {r.muted && <Icon name="bell" size={11} color={colors.textTertiary} />}
                  </Row>
                  <Txt v="bodyS" color={unread ? colors.textPrimary : colors.textTertiary} numberOfLines={1}>
                    {unread && r.unread > 1 ? `${r.unread > 9 ? '9+' : r.unread} new messages` : r.preview}{r.last_at ? ` · ${ago(r.last_at)}` : ''}
                  </Txt>
                </View>
                {unread && <View accessibilityLabel={`${r.unread} unread`} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.steel }} />}
              </Pressable>
            );
          })}
        </View>
      )}
      <PrivacyNote text="Private chats are end-to-end encrypted. Choose who can message you in" link="Privacy" onLink={() => router.push('/public-profile' as never)} />
    </>
  );
}

/** New message: pick one friend to chat, or switch to "Create group" and pick several. */
function Compose({ me, friends, onClose }: { me: string; friends: Friend[]; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState(false);
  const [pick, setPick] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  void me;
  const shown = friends.filter((f) => !q.trim() || f.name.toLowerCase().includes(q.trim().toLowerCase()));
  const direct = async (f: Friend) => {
    tap(); setBusy(f.id); setErr(null);
    try { router.push(`/dm/${await chat.startDirect(f.id)}` as never); onClose(); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  };
  const create = async () => {
    setBusy('group'); setErr(null);
    try { const c = await chat.createGroup(name.trim(), pick); router.push(`/dm/${c}` as never); onClose(); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  };

  return (
    <>
      <Row between>
        <Pressable accessibilityRole="button" accessibilityLabel="Close new message" hitSlop={8} onPress={() => { tap(); if (group) { setGroup(false); setPick([]); } else onClose(); }} style={s.iconBtn}>
          <Icon name={group ? 'chevL' : 'x'} size={19} />
        </Pressable>
        <Txt v="headingM">{group ? 'New group' : 'New message'}</Txt>
        <View style={{ width: 42 }} />
      </Row>
      <View style={s.search}>
        <Txt v="bodyMStrong" color={colors.textSecondary}>To:</Txt>
        <TextInput value={q} onChangeText={setQ} placeholder="Search friends" placeholderTextColor={colors.textTertiary} accessibilityLabel="Search friends" autoFocus maxFontSizeMultiplier={1.3}
          style={[type.bodyM, { flex: 1, minWidth: 0, color: colors.textPrimary, paddingVertical: 0 }]} />
      </View>
      {group && <Input label="Group name" value={name} onChangeText={setName} placeholder="Morning run crew" />}
      {!group && friends.length > 1 && (
        <Pressable accessibilityRole="button" onPress={() => { tap(); setGroup(true); }} style={({ pressed }) => [s.row, { marginHorizontal: -4 }, pressed && { backgroundColor: colors.bgElevated }]}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.bgRaised, alignItems: 'center', justifyContent: 'center' }}><Icon name="users" size={20} /></View>
          <Txt v="bodyMStrong" style={{ flex: 1 }}>Create a group chat</Txt>
          <Icon name="chevR" size={14} color={colors.textTertiary} />
        </Pressable>
      )}
      <Txt v="caption" color={colors.textTertiary}>{group ? `PICK FRIENDS · ${pick.length} SELECTED` : 'FRIENDS'}</Txt>
      {friends.length === 0 ? (
        <EmptyPanel icon="users" title="No friends yet" body="Add friends to message them. People who aren’t friends can still get a message request from their profile." primary={{ label: 'Find people', icon: 'users', onPress: () => { onClose(); router.setParams({ s: 'discover' } as never); } }} />
      ) : (
        <View style={{ marginHorizontal: -4 }}>
          {shown.map((f) => {
            const on = pick.includes(f.id);
            return (
              <Pressable key={f.id} accessibilityRole={group ? 'checkbox' : 'button'} accessibilityState={group ? { checked: on } : undefined} accessibilityLabel={group ? f.name : `Message ${f.name}`}
                disabled={busy === f.id} onPress={() => (group ? (tap(), setPick(on ? pick.filter((x) => x !== f.id) : [...pick, f.id].slice(0, 49))) : direct(f))}
                style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.bgElevated }]}>
                <PlayerAvatar name={f.name} size={48} userId={f.id} active={f.last_active} hideLevel />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt v="bodyMStrong" numberOfLines={1}>{f.name || 'Player'}</Txt>
                  <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{isOnline(f.last_active) ? 'Active now' : f.last_active ? `Active ${ago(f.last_active)}` : 'Friend'}</Txt>
                </View>
                {group ? (
                  <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 1.5, borderColor: colors.borderStrong, backgroundColor: on ? colors.accent : 'transparent' }}>
                    {on && <Icon name="check" size={14} color={colors.textOnAccent} strokeWidth={3} />}
                  </View>
                ) : busy === f.id ? <ActivityIndicator size="small" color={colors.textTertiary} /> : <Icon name="send" size={17} color={colors.textSecondary} />}
              </Pressable>
            );
          })}
          {shown.length === 0 && <Txt v="bodyS" color={colors.textTertiary} center>No friends match “{q.trim()}”.</Txt>}
        </View>
      )}
      {err && <Txt v="bodyS" color={colors.danger} center>{err}</Txt>}
      {group && <Button label={busy === 'group' ? 'Creating…' : `Create group${pick.length ? ` (${pick.length + 1})` : ''}`} disabled={pick.length < 1 || !name.trim() || busy === 'group'} onPress={create} />}
    </>
  );
}

const s = StyleSheet.create({
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingHorizontal: 14, borderRadius: radius.lg, backgroundColor: colors.bgElevated },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 4, borderRadius: radius.lg },
});

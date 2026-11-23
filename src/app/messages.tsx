import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Loading, PlayerAvatar, Segmented, SignedIn } from '@/components/social';
import { Button, Card, Input, Row, Screen, TopBar, Txt } from '@/components/ui';
import * as chat from '@/lib/chat';
import { ensureDevice } from '@/lib/e2ee';
import { ago, fetchFriends, useLoad } from '@/lib/social';
import { colors, radius } from '@/theme';

/** Inbox: chats (live), message requests from non-friends, and new group chats. */
export default function Messages() {
  return (
    <Screen>
      <TopBar title="Messages" right={<Pressable accessibilityLabel="Encryption and privacy" onPress={() => router.push('/security' as never)} style={{ width: 40, alignItems: 'center' }}><Icon name="lock" size={18} color={colors.textSecondary} /></Pressable>} />
      <SignedIn>{(me) => <Inbox me={me} />}</SignedIn>
    </Screen>
  );
}

function Inbox({ me }: { me: string }) {
  const [tab, setTab] = useState<'chats' | 'requests' | 'group'>('chats');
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

  const rows = (inbox.data ?? []).filter((r) => (tab === 'requests' ? r.status === 'request' : r.status === 'active'));
  const requests = (inbox.data ?? []).filter((r) => r.status === 'request').length;
  const accepted = (friends.data ?? []).filter((f) => f.status === 'accepted');

  return (
    <>
      <Segmented items={[{ id: 'chats', label: 'Chats' }, { id: 'requests', label: `Requests${requests ? ` ${requests}` : ''}` }, { id: 'group', label: 'New group' }] as const} value={tab} onChange={setTab} />
      {err && <Txt v="bodyS" color={colors.danger} center>{err}</Txt>}
      {tab === 'group' ? (
        <>
          <Input label="Group name" value={groupName} onChangeText={setGroupName} placeholder="Morning run crew" />
          <Txt v="bodyS" color={colors.textSecondary}>Pick friends (up to 49). You’ll be the owner and can make others admins.</Txt>
          {accepted.map((f) => (
            <Pressable key={f.id} accessibilityRole="checkbox" accessibilityState={{ checked: pick.includes(f.id) }} onPress={() => setPick(pick.includes(f.id) ? pick.filter((x) => x !== f.id) : [...pick, f.id])} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.lg, backgroundColor: pick.includes(f.id) ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: pick.includes(f.id) ? colors.accent : colors.glassBorder }}>
              <PlayerAvatar name={f.name} crest={f.crest} size={34} userId={f.id} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{f.name}</Txt>{pick.includes(f.id) && <Icon name="check" size={16} color={colors.accent} />}
            </Pressable>
          ))}
          {!friends.loading && accepted.length === 0 && <Txt v="bodyS" color={colors.textTertiary}>Add friends first — group chats are for people you know.</Txt>}
          <Button label={`Create group${pick.length ? ` (${pick.length + 1})` : ''}`} disabled={pick.length < 1 || !groupName.trim()} onPress={async () => {
            try { setErr(null); const c = await chat.createGroup(groupName.trim(), pick); setPick([]); setGroupName(''); router.push(`/dm/${c}` as never); } catch (e) { setErr((e as Error).message); }
          }} />
        </>
      ) : inbox.loading ? <Loading /> : inbox.error ? <Loading error={inbox.error} /> : rows.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: 6 }}><Txt v="headingS">{tab === 'requests' ? 'No message requests' : 'No chats yet'}</Txt><Txt v="bodyS" color={colors.textSecondary} center>{tab === 'requests' ? 'Messages from people who aren’t your friends wait here until you accept.' : 'Message a friend from their profile, or start a group.'}</Txt></Card>
      ) : (
        <View style={{ gap: 8 }}>
          {rows.map((r) => {
            const title = r.is_group ? r.name ?? 'Group' : r.other_name || 'Player';
            return (
              <Pressable key={r.conversation_id} accessibilityLabel={`${title}${r.unread ? `, ${r.unread} unread` : ''}`} onPress={() => router.push(`/dm/${r.conversation_id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: r.unread ? colors.accent : colors.glassBorder }}>
                <PlayerAvatar name={title} size={44} active={r.is_group ? null : r.other_last_active} hideLevel userId={r.is_group ? null : r.other_id} groupPhoto={r.is_group ? r.avatar_path : null} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Row between><Row gap={6} style={{ flexShrink: 1 }}><Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Txt>{r.muted && <Icon name="bell" size={11} color={colors.textTertiary} />}</Row><Txt v="caption" color={colors.textTertiary}>{ago(r.last_at)}</Txt></Row>
                  <Txt v="bodyS" color={r.unread ? colors.textPrimary : colors.textTertiary} numberOfLines={1}>{r.is_group ? `${r.members} · ` : ''}{r.preview}</Txt>
                </View>
                {r.unread > 0 && <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Txt v="caption" color={colors.textOnAccent}>{r.unread > 99 ? '99+' : r.unread}</Txt></View>}
              </Pressable>
            );
          })}
        </View>
      )}
      <Row gap={6} style={{ justifyContent: 'center' }}><Icon name="lock" size={11} color={colors.textTertiary} /><Txt v="caption" color={colors.textTertiary} center>Chats are end-to-end encrypted. Choose who can message you in Privacy.</Txt></Row>
    </>
  );
}

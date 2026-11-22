import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Loading, PlayerAvatar, Segmented, SignedIn } from '@/components/social';
import { Button, Card, Row, Screen, TopBar, Txt } from '@/components/ui';
import { ago, fetchFriends, fetchInbox, startGroup, useLoad } from '@/lib/social';
import { colors, radius } from '@/theme';

/** Direct messages: chats, message requests from non-friends, and new group chats. */
export default function Messages() {
  return (
    <Screen>
      <TopBar title="Messages" />
      <SignedIn>{(me) => <Inbox me={me} />}</SignedIn>
    </Screen>
  );
}

function Inbox({ me }: { me: string }) {
  const [tab, setTab] = useState<'chats' | 'requests' | 'group'>('chats');
  const inbox = useLoad(fetchInbox, [me]);
  const friends = useLoad(fetchFriends, [me]);
  const [pick, setPick] = useState<string[]>([]);
  const rows = (inbox.data ?? []).filter((r) => (tab === 'requests' ? r.status === 'request' : r.status === 'active'));
  const requests = (inbox.data ?? []).filter((r) => r.status === 'request').length;

  return (
    <>
      <Segmented items={[{ id: 'chats', label: 'Chats' }, { id: 'requests', label: `Requests${requests ? ` ${requests}` : ''}` }, { id: 'group', label: 'New group' }] as const} value={tab} onChange={setTab} />
      {tab === 'group' ? (
        <>
          <Txt v="bodyS" color={colors.textSecondary}>Pick friends for a group chat.</Txt>
          {(friends.data ?? []).filter((f) => f.status === 'accepted').map((f) => (
            <Pressable key={f.id} onPress={() => setPick(pick.includes(f.id) ? pick.filter((x) => x !== f.id) : [...pick, f.id])} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.lg, backgroundColor: pick.includes(f.id) ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: pick.includes(f.id) ? colors.accent : colors.glassBorder }}>
              <PlayerAvatar name={f.name} crest={f.crest} size={34} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{f.name}</Txt>
            </Pressable>
          ))}
          {!friends.loading && !(friends.data ?? []).some((f) => f.status === 'accepted') && <Txt v="bodyS" color={colors.textTertiary}>Add friends first.</Txt>}
          <Button label={`Create group${pick.length ? ` (${pick.length + 1})` : ''}`} disabled={pick.length < 1} onPress={async () => { const c = await startGroup('Squad', pick); router.push(`/dm/${c}` as never); }} />
        </>
      ) : inbox.loading ? <Loading /> : inbox.error ? <Loading error={inbox.error} /> : rows.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: 6 }}><Txt v="headingS">{tab === 'requests' ? 'No message requests' : 'No chats yet'}</Txt><Txt v="bodyS" color={colors.textSecondary} center>{tab === 'requests' ? 'Messages from people who aren’t your friends wait here until you accept.' : 'Message a friend from their profile.'}</Txt></Card>
      ) : (
        <View style={{ gap: 8 }}>
          {rows.map((r) => (
            <Pressable key={r.conversation_id} onPress={() => router.push(`/dm/${r.conversation_id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: r.unread ? colors.accent : colors.glassBorder }}>
              <PlayerAvatar name={r.is_group ? r.name ?? 'Group' : r.other_name ?? 'Player'} size={42} />
              <View style={{ flex: 1, gap: 2 }}>
                <Row between><Txt v="bodyMStrong" numberOfLines={1}>{r.is_group ? r.name ?? 'Group' : r.other_name || 'Player'}</Txt><Txt v="caption" color={colors.textTertiary}>{ago(r.last_at)}</Txt></Row>
                <Txt v="bodyS" color={r.unread ? colors.textPrimary : colors.textTertiary} numberOfLines={1}>{r.last_body ?? 'No messages yet'}</Txt>
              </View>
              {r.unread > 0 && <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Txt v="caption" color={colors.textOnAccent}>{r.unread}</Txt></View>}
            </Pressable>
          ))}
        </View>
      )}
      <Txt v="caption" color={colors.textTertiary} center>Choose who can message you in Profile → Public profile.</Txt>
    </>
  );
}

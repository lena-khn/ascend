import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, Empty, IconButton, Row, TopBar, Txt } from '@/components/ui';
import { serverById } from '@/data/servers';
import { ago, myServers, reportPlayer, setServer, useLoad } from '@/lib/social';
import { fetchMessages, reportMessage, sendMessage, subscribeMessages, type ChatMessage } from '@/lib/sync';
import { supabase } from '@/lib/supabase';
import { totalXp, useApp } from '@/store/app';
import { colors, gutter, radius, tint, type } from '@/theme';

/** Discord-style server: channel sidebar on the left, live chat on the right. */
export default function ServerScreen() {
  const { id, guild } = useLocalSearchParams<{ id: string; guild?: string }>();
  const insets = useSafeAreaInsets();
  // Guild chats reuse this screen with a single channel.
  const sv = guild ? { id: `guild:${id}`, name: guild, icon: 'shield' as const, color: colors.accent, blurb: 'Guild chat', groups: [{ name: 'Guild', channels: [{ id: 'chat', name: 'guild-chat', topic: 'Only your guild can see this' }, { id: 'missions', name: 'group-missions', topic: 'Plan team goals' }] }] } : serverById(id!);
  if (!sv) return <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top + 8, paddingHorizontal: gutter }}><TopBar /><Empty icon="users" title="Server not found" body="Pick one from the server list." /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: gutter }}><TopBar title={sv.name} /></View>
      <SignedIn>{(me) => <Room me={me} server={sv} />}</SignedIn>
    </View>
  );
}

type Sv = NonNullable<ReturnType<typeof serverById>> | { id: string; name: string; icon: 'shield'; color: string; blurb: string; minXp?: number; groups: { name: string; channels: { id: string; name: string; topic: string }[] }[] };

function Room({ me, server }: { me: string; server: Sv }) {
  const insets = useSafeAreaInsets();
  const xp = useApp((s) => totalXp(s));
  const [channel, setChannel] = useState(server.groups[0].channels[0].id);
  const [sidebar, setSidebar] = useState(true);
  const [draft, setDraft] = useState('');
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const joined = useLoad(() => myServers(me), [me]);
  const isGuild = server.id.startsWith('guild:');
  const member = isGuild || (joined.data ?? []).includes(server.id);
  const locked = (server.minXp ?? 0) > xp;
  const ch = server.groups.flatMap((g) => g.channels).find((c) => c.id === channel)!;

  useEffect(() => {
    let live = true;
    fetchMessages(server.id, channel).then(async (m) => {
      if (!live || !m) return;
      setMsgs(m);
      const ids = [...new Set(m.map((x) => x.user_id))];
      if (ids.length && supabase) {
        const { data } = await supabase.from('profiles').select('id, name').in('id', ids);
        if (live) setNames((n) => ({ ...n, ...Object.fromEntries((data ?? []).map((p) => [p.id, p.name || 'Player'])) }));
      }
    });
    const stop = subscribeMessages(server.id, (m) => { if (m.channel === channel) setMsgs((l) => (l.some((x) => x.id === m.id) ? l : [...l, m])); });
    return () => { live = false; stop(); };
  }, [server.id, channel]);

  if (locked) return <View style={{ padding: gutter }}><Empty icon="lock" title="Unlocks at 7,000 XP" body={`You have ${xp.toLocaleString('en-US')} XP. Keep going — it opens on its own.`} /></View>;

  const send = async () => { const b = draft.trim(); if (!b) return; setDraft(''); await sendMessage(server.id, channel, b, me); };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {sidebar && (
          <ScrollView style={{ width: 150, flexGrow: 0, borderRightWidth: 1, borderRightColor: colors.glassBorder }} contentContainerStyle={{ padding: 10, gap: 4 }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: tint(server.color, 0.2), alignItems: 'center', justifyContent: 'center', marginBottom: 6 }}><Icon name={server.icon} size={22} color={server.color} /></View>
            {server.groups.map((g) => (
              <View key={g.name} style={{ gap: 2, marginBottom: 8 }}>
                <Txt v="caption" color={colors.textTertiary}>{g.name.toUpperCase()}</Txt>
                {g.channels.map((c) => (
                  <Pressable key={c.id} onPress={() => setChannel(c.id)} style={{ paddingVertical: 6, paddingHorizontal: 8, borderRadius: radius.sm, backgroundColor: channel === c.id ? colors.accentSoft : 'transparent' }}>
                    <Txt v="bodyS" color={channel === c.id ? colors.textPrimary : colors.textSecondary} numberOfLines={1}># {c.name}</Txt>
                  </Pressable>
                ))}
              </View>
            ))}
          </ScrollView>
        )}
        <View style={{ flex: 1 }}>
          <Row gap={8} style={{ paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.glassBorder }}>
            <Pressable accessibilityLabel={sidebar ? 'Hide channels' : 'Show channels'} onPress={() => setSidebar(!sidebar)}><Icon name="more" size={18} color={colors.textSecondary} /></Pressable>
            <View style={{ flex: 1 }}><Txt v="bodyMStrong" numberOfLines={1}># {ch.name}</Txt><Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{ch.topic}</Txt></View>
            {member && !isGuild && <Pressable accessibilityRole="button" onPress={async () => { await setServer(me, server.id, false); joined.reload(); }}><Txt v="caption" color={colors.textTertiary}>Leave</Txt></Pressable>}
          </Row>
          <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}>
            {msgs.length === 0 && <Txt v="bodyS" color={colors.textTertiary}>No messages in #{ch.name} yet. Start the conversation.</Txt>}
            {msgs.map((m) => (
              <Row key={m.id} gap={10} style={{ alignItems: 'flex-start' }}>
                <PlayerAvatar name={names[m.user_id] ?? 'P'} size={32} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Row gap={6}><Txt v="bodyMStrong" color={m.user_id === me ? colors.accentLight : colors.textPrimary}>{m.user_id === me ? 'You' : names[m.user_id] ?? 'Player'}</Txt><Txt v="caption" color={colors.textTertiary}>{ago(m.created_at)}</Txt></Row>
                  <Txt v="bodyM">{m.body}</Txt>
                  {m.user_id !== me && <Pressable onPress={() => { reportMessage(m.id, me, 'chat'); reportPlayer(me, m.user_id, 'chat message'); }}><Txt v="caption" color={colors.textTertiary}>Report</Txt></Pressable>}
                </View>
              </Row>
            ))}
          </ScrollView>
          {member ? (
            <Row gap={8} style={{ padding: 10, paddingBottom: insets.bottom + 10, borderTopWidth: 1, borderTopColor: colors.glassBorder }}>
              <TextInput value={draft} onChangeText={setDraft} placeholder={`Message #${ch.name}`} placeholderTextColor={colors.textTertiary} style={[type.bodyM, { flex: 1, minHeight: 42, color: colors.textPrimary, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
              <IconButton icon="send" label="Send" onPress={send} />
            </Row>
          ) : (
            <Card style={{ margin: 10, marginBottom: insets.bottom + 10 }}>
              <Txt v="bodyS" color={colors.textSecondary}>{server.blurb} Be kind: no humiliation, no body-shaming.</Txt>
              <Button label="Join server" onPress={async () => { await setServer(me, server.id, true); joined.reload(); }} />
            </Card>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

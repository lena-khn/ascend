import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { SignedIn } from '@/components/social';
import { Button, Card, IconButton, Row, TopBar, Txt } from '@/components/ui';
import { ago, blockPlayer, fetchDms, fetchInbox, leaveConversation, markRead, reportPlayer, sendDm, subscribeDms, useLoad, type DM } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { levelFromXp } from '@/lib/xp';
import { rankOf, totalXp, useApp } from '@/store/app';
import { colors, gutter, radius, type } from '@/theme';

const REACTIONS = [{ id: 'fire', e: '🔥' }, { id: 'strong', e: '💪' }, { id: 'clap', e: '👏' }, { id: 'heart', e: '❤️' }] as const;

/** A direct or group chat: messages, reactions, progress cards, requests, block and report. */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top + 8 }}>
      <SignedIn>{(me) => <Thread id={id!} me={me} />}</SignedIn>
    </View>
  );
}

function Thread({ id, me }: { id: string; me: string }) {
  const insets = useSafeAreaInsets();
  const s = useApp();
  const meta = useLoad(async () => (await fetchInbox()).find((r) => r.conversation_id === id) ?? null, [id]);
  const [msgs, setMsgs] = useState<DM[]>([]);
  const [draft, setDraft] = useState('');
  const [reactions, setReactions] = useState<Record<number, string>>({});
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    let live = true;
    fetchDms(id).then((m) => { if (live) setMsgs(m); });
    markRead(me, id);
    const stop = subscribeDms(id, (m) => setMsgs((l) => (l.some((x) => x.id === m.id) ? l : [...l, m])));
    return () => { live = false; stop(); };
  }, [id, me]);

  const m = meta.data;
  const title = m ? (m.is_group ? m.name ?? 'Group' : m.other_name || 'Player') : 'Chat';
  const request = m?.status === 'request';
  const send = async (body: string, kind: DM['kind'] = 'text', data: Record<string, unknown> = {}) => { if (!body.trim()) return; setDraft(''); await sendDm(me, id, body.trim(), kind, data); };
  const shareProgress = () => {
    const lv = levelFromXp(totalXp(s)).level;
    const rk = rankOf(s).rank.name;
    send(`Level ${lv} · ${rk} · ${Object.keys(s.achievements).length} achievements`, 'progress', { level: lv, rank: rk });
  };
  const react = async (msg: number, emoji: string) => {
    if (!supabase) return;
    setReactions((r) => ({ ...r, [msg]: emoji }));
    await supabase.from('dm_reactions').upsert({ message_id: msg, user_id: me, emoji });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingHorizontal: gutter }}><TopBar title={title} right={<IconButton icon="more" label="Chat options" onPress={() => setMenu(!menu)} />} /></View>
      {menu && m && !m.is_group && m.other_id && (
        <Card style={{ marginHorizontal: gutter }}>
          <Button label="Report" kind="secondary" onPress={() => { reportPlayer(me, m.other_id!, 'direct message', { dm_message_id: msgs.filter((x) => x.sender_id !== me).at(-1)?.id }); setMenu(false); }} />
          <Button label="Block" kind="ghost" onPress={async () => { await blockPlayer(m.other_id!); setMenu(false); }} />
          <Button label="Leave chat" kind="ghost" onPress={() => leaveConversation(me, id)} />
        </Card>
      )}
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 10 }}>
        {msgs.length === 0 && <Txt v="bodyS" color={colors.textTertiary} center>Say hi. Be kind and keep it about the journey.</Txt>}
        {msgs.map((x) => {
          const mine = x.sender_id === me;
          const card = x.kind !== 'text';
          return (
            <View key={x.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', gap: 4 }}>
              <View style={{ padding: 12, borderRadius: radius.lg, backgroundColor: mine ? colors.accent : colors.glassCard, borderWidth: card ? 1 : 0, borderColor: colors.accentLight }}>
                {card && <Row gap={6} style={{ marginBottom: 4 }}><Icon name={x.kind === 'challenge' ? 'swords' : x.kind === 'achievement' ? 'star' : 'chart'} size={14} color={mine ? colors.textOnAccent : colors.accentLight} /><Txt v="caption" color={mine ? colors.textOnAccent : colors.accentLight}>{x.kind === 'challenge' ? 'CHALLENGE' : x.kind === 'achievement' ? 'ACHIEVEMENT' : 'PROGRESS CARD'}</Txt></Row>}
                <Txt v="bodyM" color={mine ? colors.textOnAccent : colors.textPrimary}>{x.body}</Txt>
              </View>
              <Row gap={6} style={{ alignSelf: mine ? 'flex-end' : 'flex-start' }}>
                <Txt v="caption" color={colors.textTertiary}>{ago(x.created_at)}</Txt>
                {!mine && REACTIONS.map((r) => <Pressable key={r.id} hitSlop={4} onPress={() => react(x.id, r.id)}><Txt v="caption" style={{ opacity: reactions[x.id] === r.id ? 1 : 0.4 }}>{r.e}</Txt></Pressable>)}
              </Row>
            </View>
          );
        })}
      </ScrollView>
      {request ? (
        <Card style={{ margin: gutter, marginBottom: insets.bottom + 12 }}>
          <Txt v="bodyS" color={colors.textSecondary}>This is a message request. They can’t see if you’ve read it until you accept.</Txt>
          <Button label="Accept" onPress={async () => { await markRead(me, id, true); meta.reload(); }} />
          <Button label="Block" kind="ghost" onPress={() => m?.other_id && blockPlayer(m.other_id)} />
        </Card>
      ) : (
        <Row gap={8} style={{ paddingHorizontal: gutter, paddingTop: 8, paddingBottom: insets.bottom + 10, borderTopWidth: 1, borderTopColor: colors.glassBorder }}>
          <IconButton icon="chart" label="Share progress card" onPress={shareProgress} />
          <TextInput value={draft} onChangeText={setDraft} placeholder="Message" placeholderTextColor={colors.textTertiary} style={[type.bodyM, { flex: 1, minHeight: 42, color: colors.textPrimary, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
          <IconButton icon="send" label="Send" onPress={() => send(draft)} />
        </Row>
      )}
    </KeyboardAvoidingView>
  );
}

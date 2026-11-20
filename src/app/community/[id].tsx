import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Avatar, ProgressBar, RankBadge } from '@/components/rpg';
import { Card, Chip, Empty, IconButton, Orb, Row, Screen, TopBar, Txt } from '@/components/ui';
import { CHANNELS, SAMPLE_MESSAGES } from '@/data/content';
import { backendConnected } from '@/lib/supabase';
import { communityAccess } from '@/lib/xp';
import { totalXp, useApp } from '@/store/app';
import { colors, gutter, radius, tint, type } from '@/theme';

export default function CommunityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const insets = useSafeAreaInsets();
  const total = totalXp(s);
  const c = communityAccess(total).find((x) => x.id === id);
  const [channel, setChannel] = useState(CHANNELS[0].id);
  const [draft, setDraft] = useState('');
  const [mine, setMine] = useState<{ text: string }[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  if (!c) return <Screen><TopBar /><Empty icon="users" title="Community not found" body="Try the list of communities." /></Screen>;

  if (!c.unlocked) {
    return (
      <Screen orbs={<Orb size={460} color={c.color} opacity={0.3} style={{ left: -40, top: -120 }} />}>
        <TopBar title={c.name} />
        <View style={{ alignItems: 'center', gap: 12 }}>
          <View style={{ width: 88, height: 88, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(c.color, 0.18), borderWidth: 1.5, borderColor: tint(c.color, 0.6) }}>
            <Icon name="lock" size={36} color={c.color} />
          </View>
          <Txt v="displayM" center>{c.name}</Txt>
          <RankBadge name={c.rank} />
          <Txt v="bodyM" color={colors.textSecondary} center>{c.blurb}</Txt>
        </View>
        <Card>
          <Row between><Txt v="headingS">Your progress</Txt><Txt v="hudS" color={colors.textSecondary}>{total.toLocaleString('en-US')} / {c.min.toLocaleString('en-US')} XP</Txt></Row>
          <ProgressBar progress={c.progress} color={c.color} />
          <Txt v="bodyS" color={colors.textSecondary}>{(c.min - total).toLocaleString('en-US')} XP to go. At your pace that’s steady days, not all-nighters.</Txt>
        </Card>
        <Card style={{ gap: 8 }}>
          <Txt v="headingS">Inside</Txt>
          {['Accountability pods of 5–8 people', 'Challenge rooms and weekly leaderboards', 'Study, training and goal-sharing channels', `${c.members.toLocaleString('en-US')} members`].map((x) => (
            <Row key={x} gap={8}><Icon name="check" size={14} color={c.color} /><Txt v="bodyS" color={colors.textSecondary}>{x}</Txt></Row>
          ))}
        </Card>
      </Screen>
    );
  }

  const ch = CHANNELS.find((x) => x.id === channel)!;
  const msgs = SAMPLE_MESSAGES.filter((m) => !blocked.includes(m.from));
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bgBase }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: gutter, gap: 12 }}>
        <TopBar title={c.name} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {CHANNELS.map((x) => <Chip key={x.id} label={`# ${x.name}`} selected={channel === x.id} onPress={() => setChannel(x.id)} />)}
        </ScrollView>
        <Txt v="bodyS" color={colors.textTertiary}>{ch.detail} · be kind, no humiliation, no body-shaming</Txt>
      </View>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: 12 }}>
        {!backendConnected && <Card><Txt v="bodyS" color={colors.textSecondary}>Preview: sample messages. Live chat turns on when your account syncs.</Txt></Card>}
        {msgs.map((m) => (
          <View key={m.from} style={{ flexDirection: 'row', gap: 10 }}>
            <Avatar name={m.from} size={36} />
            <View style={{ flex: 1, gap: 4 }}>
              <Row between><Txt v="bodyMStrong">{m.from} <Txt v="caption" color={colors.textTertiary}>{m.ago}</Txt></Txt>
                <Pressable hitSlop={8} accessibilityLabel={`Report or block ${m.from}`} onPress={() => setBlocked([...blocked, m.from])}><Icon name="more" size={18} color={colors.textTertiary} /></Pressable>
              </Row>
              <View style={{ backgroundColor: colors.bgSurface, borderRadius: radius.lg, borderTopLeftRadius: 4, padding: 12 }}><Txt v="bodyM">{m.text}</Txt></View>
              <Row gap={6}><Icon name="flame" size={14} color={colors.accentLight} /><Txt v="caption" color={colors.textSecondary}>{m.reactions}</Txt></Row>
            </View>
          </View>
        ))}
        {mine.map((m, i) => (
          <View key={i} style={{ alignSelf: 'flex-end', maxWidth: '80%', backgroundColor: colors.accent, borderRadius: radius.lg, borderTopRightRadius: 4, padding: 12 }}>
            <Txt v="bodyM" color={colors.textOnAccent}>{m.text}</Txt>
          </View>
        ))}
        {blocked.length > 0 && <Txt v="caption" color={colors.textTertiary} center>Blocked {blocked.join(', ')}. Reports go to moderators.</Txt>}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: colors.borderSubtle, backgroundColor: colors.bgSurface }}>
        <TextInput value={draft} onChangeText={setDraft} placeholder={`Message #${ch.name}`} placeholderTextColor={colors.textTertiary} style={[type.bodyM, { flex: 1, color: colors.textPrimary, backgroundColor: colors.bgElevated, borderRadius: radius.pill, paddingHorizontal: 16, minHeight: 44 }]} />
        <IconButton icon="send" label="Send" size={44} onPress={() => { if (draft.trim()) { setMine([...mine, { text: draft.trim() }]); setDraft(''); } }} />
      </View>
    </KeyboardAvoidingView>
  );
}

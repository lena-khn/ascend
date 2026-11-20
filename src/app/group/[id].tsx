import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar } from '@/components/rpg';
import { Button, Card, Chip, Empty, Input, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { GROUP_CHECKINS, GROUPS } from '@/data/community';
import { dateKey } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [msg, setMsg] = useState('');
  const [chat, setChat] = useState<string[]>([]);
  const [code] = useState(() => Math.random().toString(36).slice(2, 8).toUpperCase());

  if (id === 'new') {
    return (
      <Screen footer={<Button label="Create group" disabled={!name.trim()} onPress={() => router.back()} />}>
        <TopBar title="New group" />
        <Input label="Group name" value={name} onChangeText={setName} placeholder="Gym brothers" />
        <Input label="Shared goal" value={goal} onChangeText={setGoal} placeholder="4 workouts a week" />
        <Card><Txt v="bodyS" color={colors.textSecondary}>Private groups are invite-only. Share code <Txt v="hudS" color={colors.accentLight}>{code}</Txt> with friends once accounts sync.</Txt></Card>
      </Screen>
    );
  }

  const g = GROUPS.find((x) => x.id === id);
  if (!g) return <Screen><TopBar /><Empty icon="users" title="Group not found" body="Pick one from Community." /></Screen>;
  const joined = s.groupIds.includes(g.id);
  const mine = s.checkIns.find((c) => c.date === dateKey());

  return (
    <Screen footer={!joined ? <Button label="Join group" onPress={() => s.toggleGroup(g.id)} /> : mine ? undefined : <Button label="Check in for today" onPress={() => router.push('/check-in')} />}>
      <TopBar title={g.name} />
      <Txt v="bodyM" color={colors.textSecondary}>{g.goal}</Txt>
      <Row gap={6}><Chip label={`${g.members} members`} /><Chip label={`${g.checkedIn + (mine ? 1 : 0)} checked in today`} /></Row>
      <SectionHeader title="Today’s check-ins" />
      {mine && joined && <Card accent={colors.accent}><Txt v="bodyMStrong">You</Txt><Txt v="bodyS" color={colors.textSecondary}>{mine.completed}{mine.next ? ` · Next: ${mine.next}` : ''}</Txt></Card>}
      {GROUP_CHECKINS.map((c) => (
        <Row key={c.from} gap={10} style={{ alignItems: 'flex-start' }}>
          <Avatar name={c.from} size={34} />
          <View style={{ flex: 1, padding: 12, borderRadius: radius.lg, backgroundColor: colors.bgSurface }}><Txt v="bodyMStrong">{c.from}</Txt><Txt v="bodyS" color={colors.textSecondary}>{c.text}</Txt></View>
        </Row>
      ))}
      {joined && (
        <>
          <SectionHeader title="Group chat" />
          {chat.map((m, i) => <View key={i} style={{ alignSelf: 'flex-end', maxWidth: '80%', padding: 12, borderRadius: radius.lg, backgroundColor: colors.accent }}><Txt v="bodyM" color={colors.textOnAccent}>{m}</Txt></View>)}
          <Row gap={8} style={{ alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}><Input label="" value={msg} onChangeText={setMsg} placeholder="Message the group" /></View>
            <Button label="Send" kind="secondary" style={{ height: 52 }} disabled={!msg.trim()} onPress={() => { setChat([...chat, msg.trim()]); setMsg(''); }} />
          </Row>
          <Button label="Leave group" kind="ghost" onPress={() => s.toggleGroup(g.id)} />
        </>
      )}
      <Txt v="caption" color={colors.textTertiary} center>Preview members until accounts sync. Be kind; report anything harmful.</Txt>
    </Screen>
  );
}

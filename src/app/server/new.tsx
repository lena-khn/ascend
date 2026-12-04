import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Loading, SignedIn } from '@/components/social';
import { ProgressBar } from '@/components/rpg';
import { Button, Card, Chip, Input, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { SERVER_COLORS, SERVER_ICONS } from '@/data/servers';
import { createServer, fetchGroupGate, GROUP_TIERS, useLoad, type GroupGate } from '@/lib/social';
import { colors, radius, tint } from '@/theme';


/**
 * Create a community group (server). Unlocked by a verified streak: 7 days → 1 group, 60 → 3,
 * 90 → 5 (checked again on the server). Public groups are searchable; private ones are by request.
 */
export default function NewServer() {
  return (
    <Screen>
      <TopBar title="New group" />
      <SignedIn>{(me) => <Gate me={me} />}</SignedIn>
    </Screen>
  );
}

function Gate({ me }: { me: string }) {
  const gate = useLoad(fetchGroupGate, [me]);
  if (gate.loading) return <Loading error={gate.error} />;
  const g = gate.data;
  if (g && !g.can_create) return <Locked g={g} />;
  return (
    <>
      {g && !g.exempt && <Txt v="bodyS" color={colors.textSecondary} center>{`${g.streak}-day verified streak · you can own ${g.allowed} group${g.allowed === 1 ? '' : 's'} (${g.owned} used)`}</Txt>}
      <Form />
    </>
  );
}

/** Not unlocked yet (or at the limit): where you are, what's next, and the full ladder. */
function Locked({ g }: { g: GroupGate }) {
  const target = g.next_at ?? 90;
  return (
    <>
      <Card style={{ gap: 12, alignItems: 'center', paddingVertical: 22 }}>
        <Icon name="flame" size={30} color={colors.textPrimary} filled={g.streak > 0} />
        <Txt v="headingL" center>{g.allowed === 0 ? `Creating groups unlocks at a ${GROUP_TIERS[0].days}-day streak` : `You own ${g.owned} of ${g.allowed} groups`}</Txt>
        <Txt v="bodyM" color={colors.textSecondary} center>
          {g.allowed === 0 ? `Your verified streak is ${g.streak} day${g.streak === 1 ? '' : 's'}. Complete at least one habit every day to get there. You can join any group meanwhile.`
            : g.next_at ? `Reach a ${g.next_at}-day streak to own up to ${g.next_allowed}.` : 'That’s the most anyone can own.'}
        </Txt>
        {g.next_at && <View style={{ alignSelf: 'stretch', gap: 6 }}><ProgressBar progress={Math.min(1, g.streak / target)} height={8} /><Txt v="caption" color={colors.textTertiary} center>{g.streak} / {target} days</Txt></View>}
      </Card>
      <Card style={{ gap: 10 }}>
        {GROUP_TIERS.map((t) => (
          <Row key={t.days} gap={10}>
            <Icon name={g.streak >= t.days ? 'check' : 'lock'} size={15} color={g.streak >= t.days ? colors.success : colors.textTertiary} />
            <Txt v="bodyM" style={{ flex: 1 }}>{t.days}-day streak</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>{t.groups} group{t.groups === 1 ? '' : 's'}</Txt>
          </Row>
        ))}
        <Txt v="caption" color={colors.textTertiary}>Verified streak: days in a row with at least one completed habit, counted on our server while you’re signed in. Groups you already own are always kept.</Txt>
      </Card>
      <Button label="Find a group to join" onPress={() => router.replace('/community?s=discover&tab=groups' as never)} />
    </>
  );
}

function Form() {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [icon, setIcon] = useState<IconName>('globe');
  const [color, setColor] = useState(SERVER_COLORS[1]);
  const [vis, setVis] = useState<'public' | 'private'>('public');
  const [channels, setChannels] = useState('general, introductions, wins, questions');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const list = channels.split(',').map((c) => c.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')).filter((c) => c.length >= 2).slice(0, 20);

  return (
    <>
      <Row gap={14} style={{ alignSelf: 'center' }}>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: tint(color, 0.2), alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={30} color={color} /></View>
        <View><Txt v="headingM">{name.trim() || 'Your group'}</Txt><Txt v="bodyS" color={colors.textTertiary}>{vis === 'public' ? 'Public · anyone can join' : 'Private · join by request'}</Txt></View>
      </Row>
      <Input label="Name (3–40 characters)" value={name} onChangeText={setName} placeholder="Morning Runners" />
      <Input label="What is it for?" value={desc} onChangeText={setDesc} multiline placeholder="Early miles, honest check-ins, no ego." />
      <SectionHeader title="Look" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {SERVER_ICONS.map((i) => (
          <Pressable key={i} accessibilityLabel={`Icon ${i}`} accessibilityState={{ selected: icon === i }} onPress={() => setIcon(i)} style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: icon === i ? colors.accent : colors.glassBorder, backgroundColor: colors.glassCard }}>
            <Icon name={i} size={20} color={icon === i ? colors.accent : colors.textSecondary} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {SERVER_COLORS.map((c) => <Pressable key={c} accessibilityLabel={`Colour ${c}`} accessibilityState={{ selected: color === c }} onPress={() => setColor(c)} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c, borderWidth: 3, borderColor: color === c ? colors.accent : colors.bgBase }} />)}
      </View>
      <SectionHeader title="Who can join" />
      <Row gap={8}><Chip label="Public" selected={vis === 'public'} onPress={() => setVis('public')} /><Chip label="Private (requests)" selected={vis === 'private'} onPress={() => setVis('private')} /></Row>
      <Input label="Channels (comma separated)" value={channels} onChangeText={setChannels} />
      <Txt v="caption" color={colors.textTertiary}>{list.map((c) => `#${c}`).join('  ')}</Txt>
      <Card style={{ borderRadius: radius.xl }}>
        <Txt v="bodyS" color={colors.textSecondary}>You’ll be the owner. You can add admins and moderators, approve requests, and remove or ban people. Server chats are community spaces — not end-to-end encrypted — and follow the community rules.</Txt>
      </Card>
      {err && <Txt v="bodyS" color={colors.danger} center>{err}</Txt>}
      <Button label={busy ? 'Creating…' : 'Create group'} disabled={busy || name.trim().length < 3 || list.length === 0} onPress={async () => {
        setBusy(true); setErr(null);
        try { const id = await createServer(name.trim(), desc.trim(), icon, color, vis, list); router.replace(`/server/${id}` as never); } catch (e) { setErr((e as Error).message); }
        setBusy(false);
      }} />
    </>
  );
}

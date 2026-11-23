import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ActionSheet } from '@/components/chat-ui';
import { Icon, type IconName } from '@/components/icon';
import { Loading, PlayerAvatar, Segmented, SignedIn } from '@/components/social';
import { Button, Card, Chip, Input, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { SERVER_COLORS, SERVER_ICONS } from '@/data/servers';
import {
  deleteServer, fetchServerInfo, fetchServerPeople, isOnline, kickFromServer, rankOfRole, respondServer, setServerChannel, setServerRole, updateServer, useLoad,
  type ServerPerson, type ServerRole,
} from '@/lib/social';
import { colors, radius } from '@/theme';

/** Server settings for owners and admins. The database enforces every permission again. */
export default function ServerSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <TopBar title="Server settings" />
      <SignedIn>{(me) => <Settings id={id!} me={me} />}</SignedIn>
    </Screen>
  );
}

function Settings({ id, me }: { id: string; me: string }) {
  const info = useLoad(() => fetchServerInfo(id), [id]);
  const people = useLoad(() => fetchServerPeople(id), [id]);
  const [tab, setTab] = useState<'about' | 'channels' | 'people'>('about');
  const [edit, setEdit] = useState<{ name: string; description: string; icon: string; color: string; visibility: 'public' | 'private' } | null>(null);
  const [channel, setChannel] = useState('');
  const [topic, setTopic] = useState('');
  const [menu, setMenu] = useState<ServerPerson | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (info.loading) return <Loading />;
  const c = info.data;
  if (!c) return <Loading error={info.error ?? 'Server not found'} />;
  const mine = rankOfRole(c.my_role);
  if (mine < 3) return <Card><Txt v="bodyM">Only owners and admins can change server settings.</Txt></Card>;
  const form = edit ?? { name: c.name, description: c.description, icon: c.icon, color: c.color, visibility: c.visibility };
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { setNote(null); await fn(); if (ok) setNote(ok); info.reload(); people.reload(); } catch (e) { setNote((e as Error).message); } };
  const requests = (people.data ?? []).filter((p) => p.requested);
  const members = (people.data ?? []).filter((p) => !p.requested);

  return (
    <>
      <Segmented items={[{ id: 'about', label: 'About' }, { id: 'channels', label: 'Channels' }, { id: 'people', label: `People${requests.length ? ` · ${requests.length}` : ''}` }] as const} value={tab} onChange={setTab} />
      {note && <Txt v="bodyS" color={note.endsWith('.') ? colors.textSecondary : colors.danger} center>{note}</Txt>}

      {tab === 'about' && (
        <>
          <Input label="Name" value={form.name} onChangeText={(t) => setEdit({ ...form, name: t })} />
          <Input label="Description" value={form.description} onChangeText={(t) => setEdit({ ...form, description: t })} multiline />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SERVER_ICONS.map((i) => <Pressable key={i} accessibilityLabel={`Icon ${i}`} onPress={() => setEdit({ ...form, icon: i })} style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: form.icon === i ? colors.accent : colors.glassBorder }}><Icon name={i as IconName} size={18} color={form.icon === i ? colors.accent : colors.textSecondary} /></Pressable>)}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{SERVER_COLORS.map((col) => <Pressable key={col} accessibilityLabel={`Colour ${col}`} onPress={() => setEdit({ ...form, color: col })} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: col, borderWidth: 3, borderColor: form.color === col ? colors.accent : colors.bgBase }} />)}</View>
          <Row gap={8}><Chip label="Public" selected={form.visibility === 'public'} onPress={() => setEdit({ ...form, visibility: 'public' })} /><Chip label="Private (requests)" selected={form.visibility === 'private'} onPress={() => setEdit({ ...form, visibility: 'private' })} /></Row>
          <Button label="Save" disabled={!edit} onPress={() => run(async () => { await updateServer(id, form); setEdit(null); }, 'Saved.')} />
          {c.my_role === 'owner' && (confirmDelete ? (
            <Card accent={colors.danger}>
              <Txt v="bodyS">Delete “{c.name}” for everyone? All its messages are deleted. This can’t be undone.</Txt>
              <Button label="Delete server" kind="secondary" onPress={() => run(async () => { await deleteServer(id); router.replace('/servers' as never); })} />
              <Button label="Keep it" kind="ghost" onPress={() => setConfirmDelete(false)} />
            </Card>
          ) : <Button label="Delete server" kind="ghost" onPress={() => setConfirmDelete(true)} />)}
        </>
      )}

      {tab === 'channels' && (
        <>
          {c.channels.map((ch) => (
            <Row key={ch.id} gap={10} style={{ padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
              <View style={{ flex: 1 }}><Txt v="bodyMStrong"># {ch.id}</Txt>{!!ch.topic && <Txt v="caption" color={colors.textTertiary}>{ch.topic}</Txt>}</View>
              <Pressable accessibilityLabel={`Delete #${ch.id}`} hitSlop={8} onPress={() => run(() => setServerChannel(id, ch.id, '', true), `#${ch.id} deleted.`)}><Icon name="x" size={16} color={colors.textTertiary} /></Pressable>
            </Row>
          ))}
          <SectionHeader title="Add or update a channel" />
          <Input label="Name (letters, numbers, dashes)" value={channel} onChangeText={(t) => setChannel(t.toLowerCase().replace(/[^a-z0-9-]+/g, '-'))} placeholder="race-plans" />
          <Input label="Topic" value={topic} onChangeText={setTopic} placeholder="Plans for upcoming races" />
          <Button label="Save channel" kind="secondary" disabled={channel.replace(/-/g, '').length < 2} onPress={() => run(async () => { await setServerChannel(id, channel.replace(/^-+|-+$/g, ''), topic.trim()); setChannel(''); setTopic(''); }, 'Channel saved.')} />
        </>
      )}

      {tab === 'people' && (
        <>
          {requests.length > 0 && <SectionHeader title={`Join requests · ${requests.length}`} />}
          {requests.map((r) => (
            <Card key={r.user_id} style={{ gap: 8 }}>
              <Row gap={10}><PlayerAvatar name={r.name} size={34} userId={r.user_id} hideLevel /><Txt v="bodyMStrong" style={{ flex: 1 }}>{r.name}</Txt></Row>
              {!!r.message && <Txt v="bodyS" color={colors.textSecondary}>“{r.message}”</Txt>}
              <Row gap={8}><Button label="Accept" style={{ flex: 1 }} onPress={() => run(() => respondServer(id, r.user_id, true))} /><Button label="Decline" kind="secondary" style={{ flex: 1 }} onPress={() => run(() => respondServer(id, r.user_id, false))} /></Row>
            </Card>
          ))}
          <SectionHeader title={`Members · ${members.length}`} />
          {members.map((p) => (
            <Pressable key={p.user_id} disabled={p.user_id === me} onPress={() => setMenu(p)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
              <PlayerAvatar name={p.name} crest={p.crest} size={34} userId={p.user_id} active={p.last_active} hideLevel />
              <View style={{ flex: 1 }}><Txt v="bodyMStrong">{p.user_id === me ? 'You' : p.name}</Txt><Txt v="caption" color={colors.textTertiary}>{(p.role ?? 'member').charAt(0).toUpperCase() + (p.role ?? 'member').slice(1)}{isOnline(p.last_active) ? ' · online' : ''}</Txt></View>
              {p.user_id !== me && <Icon name="more" size={16} color={colors.textTertiary} />}
            </Pressable>
          ))}
        </>
      )}

      <ActionSheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.name} actions={menu ? [
        { icon: 'user' as const, label: 'View profile', onPress: () => router.push(`/player/${menu.user_id}` as never) },
        ...((['admin', 'moderator', 'member'] as ServerRole[]).filter((r) => r !== menu.role && rankOfRole(r) < mine && rankOfRole(menu.role) < mine)
          .map((r) => ({ icon: 'shield' as const, label: `Make ${r}`, onPress: () => run(() => setServerRole(id, menu.user_id, r), `${menu.name} is now ${r}.`) }))),
        ...(c.my_role === 'owner' ? [{ icon: 'crown' as const, label: 'Transfer ownership', onPress: () => run(() => setServerRole(id, menu.user_id, 'owner'), `${menu.name} now owns the server.`) }] : []),
        ...(rankOfRole(menu.role) < mine ? [
          { icon: 'x' as const, label: 'Remove from server', danger: true, onPress: () => run(() => kickFromServer(id, menu.user_id, false), `${menu.name} removed.`) },
          { icon: 'ban' as const, label: 'Ban from server', danger: true, onPress: () => run(() => kickFromServer(id, menu.user_id, true), `${menu.name} banned.`) },
        ] : []),
      ] : []} />
    </>
  );
}

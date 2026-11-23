import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ActionSheet, ReportSheet } from '@/components/chat-ui';
import { Icon } from '@/components/icon';
import { Loading, PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, Input, Row, Screen, SectionHeader, Toggle, TopBar, Txt } from '@/components/ui';
import { uploadGroupPhoto } from '@/lib/avatars';
import * as chat from '@/lib/chat';
import { useApp } from '@/store/app';
import { safetyNumberWith } from '@/lib/e2ee';
import { blockPlayer, fetchFriends, isOnline, report, useLoad } from '@/lib/social';
import { colors, radius } from '@/theme';

/** Chat details: members and roles, group settings, safety numbers, mute, leave, block, report. */
export default function ChatInfo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <TopBar title="Chat info" />
      <SignedIn>{(me) => <Info id={id!} me={me} />}</SignedIn>
    </Screen>
  );
}

function Info({ id, me }: { id: string; me: string }) {
  const info = useLoad(() => chat.info(id), [id]);
  const ppl = useLoad(() => chat.people(id), [id]);
  const friends = useLoad(fetchFriends, [me]);
  const [note, setNote] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [desc, setDesc] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [menuFor, setMenuFor] = useState<chat.Person | null>(null);
  const [safety, setSafety] = useState<{ name: string; number: string; theirs: number } | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);

  if (info.loading || ppl.loading) return <Loading />;
  if (!info.data) return <Loading error={info.error ?? 'Chat not found'} />;
  const c = info.data;
  const admin = c.my_role === 'owner' || c.my_role === 'admin';
  const others = (ppl.data ?? []).filter((p) => p.user_id !== me);
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { setNote(null); await fn(); if (ok) setNote(ok); info.reload(); ppl.reload(); } catch (e) { setNote((e as Error).message); } };
  const showSafety = async (p: chat.Person) => {
    const s = await safetyNumberWith(me, id, p.user_id).catch(() => null);
    if (s) setSafety({ name: p.name, number: s.number, theirs: s.theirDevices });
  };
  const minor = useApp.getState().assessment?.age === '13–17';
  const pickPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6, base64: true, exif: false });
    const a = r.assets?.[0];
    if (r.canceled || !a?.base64) return;
    run(() => uploadGroupPhoto(me, id, a.base64!, c.name ?? 'Group', c.description), 'Group picture updated. It’s visible to members (not end-to-end encrypted).');
  };
  const candidates = (friends.data ?? []).filter((f) => f.status === 'accepted' && !(ppl.data ?? []).some((p) => p.user_id === f.id));

  return (
    <>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <PlayerAvatar name={c.is_group ? c.name ?? 'Group' : others[0]?.name ?? 'Chat'} crest={c.is_group ? undefined : others[0]?.crest} size={80} hideLevel userId={c.is_group ? null : others[0]?.user_id} groupPhoto={c.is_group ? c.avatar_path : null} />
        {c.is_group && admin && !minor && <Pressable accessibilityRole="button" onPress={pickPhoto}><Txt v="bodyS" color={colors.accent}>Change group picture</Txt></Pressable>}
        <Txt v="headingL" center>{c.is_group ? c.name : others[0]?.name || 'Chat'}</Txt>
        {c.is_group ? <Txt v="bodyS" color={colors.textSecondary} center>{c.description || 'No description'}</Txt> : others[0]?.username ? <Txt v="bodyS" color={colors.textTertiary}>@{others[0].username}</Txt> : null}
      </View>

      <Card style={{ gap: 10 }} onPress={() => router.push('/security' as never)}>
        <Row gap={10}><Icon name="lock" size={18} color={colors.accentLight} /><Txt v="headingS" style={{ flex: 1 }}>End-to-end encrypted</Txt><Icon name="chevR" size={14} color={colors.textTertiary} /></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Messages and photos here are encrypted on your device. ASCEND’s servers and moderators can’t read them. {c.is_group ? 'People added later can’t read earlier messages; people removed can’t read new ones.' : ''} This encryption hasn’t been independently audited yet.</Txt>
      </Card>

      {c.is_group && admin && (
        <Card>
          <Input label="Group name" value={name ?? c.name ?? ''} onChangeText={setName} />
          <Input label="Description" value={desc ?? c.description} onChangeText={setDesc} multiline placeholder="What this group is for" />
          {(name !== null || desc !== null) && <Button label="Save" kind="secondary" onPress={() => run(async () => { await chat.updateGroup(id, (name ?? c.name ?? '').trim(), (desc ?? c.description).trim()); setName(null); setDesc(null); }, 'Saved.')} />}
        </Card>
      )}

      <Card>
        <Row between><View style={{ flex: 1 }}><Txt v="bodyMStrong">Mute notifications</Txt><Txt v="bodyS" color={colors.textTertiary}>Unread counts still show</Txt></View><Toggle label="Mute" value={c.muted} onChange={(v) => run(() => chat.setMuted(me, id, v))} /></Row>
      </Card>
      {note && <Txt v="bodyS" color={note === 'Saved.' || note.endsWith('.') ? colors.textSecondary : colors.danger} center>{note}</Txt>}

      <SectionHeader title={c.is_group ? `Members · ${ppl.data?.length ?? 0}/50` : 'Verify encryption'} action={c.is_group && admin ? (adding ? 'Done' : 'Add') : undefined} onAction={() => setAdding(!adding)} />
      {adding && (
        <View style={{ gap: 8 }}>
          {candidates.length === 0 && <Txt v="bodyS" color={colors.textTertiary}>All your friends are already here (you can add friends only).</Txt>}
          {candidates.map((f) => (
            <Pressable key={f.id} onPress={() => run(() => chat.addMember(id, f.id), `${f.name} added.`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
              <PlayerAvatar name={f.name} crest={f.crest} size={34} userId={f.id} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{f.name}</Txt><Icon name="plus" size={16} color={colors.accentLight} />
            </Pressable>
          ))}
        </View>
      )}
      <View style={{ gap: 8 }}>
        {(ppl.data ?? []).map((p) => (
          <Pressable key={p.user_id} onPress={() => (p.user_id === me ? null : setMenuFor(p))} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <PlayerAvatar name={p.name} crest={p.crest} size={38} active={p.last_active} userId={p.user_id} />
            <View style={{ flex: 1 }}>
              <Txt v="bodyMStrong">{p.user_id === me ? 'You' : p.name || 'Member'}</Txt>
              <Txt v="caption" color={colors.textTertiary}>{[p.role !== 'member' ? p.role[0].toUpperCase() + p.role.slice(1) : null, p.status === 'request' ? 'hasn’t accepted yet' : null, isOnline(p.last_active) ? 'online' : null].filter(Boolean).join(' · ') || ' '}</Txt>
            </View>
            {p.user_id !== me && <Icon name="more" size={16} color={colors.textTertiary} />}
          </Pressable>
        ))}
      </View>

      {safety && (
        <Card accent={colors.accent} style={{ gap: 8 }}>
          <Txt v="headingS">Safety number with {safety.name}</Txt>
          <Txt v="hudM" center style={{ letterSpacing: 1 }}>{safety.number}</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Compare this with {safety.name}’s screen in person or on a call. If the numbers match, nobody — including ASCEND — is intercepting your messages. It changes when either of you adds, resets or removes a device ({safety.theirs} device{safety.theirs === 1 ? '' : 's'} for them now).</Txt>
          <Button label="Close" kind="ghost" onPress={() => setSafety(null)} />
        </Card>
      )}

      {c.is_group ? (
        <Button label="Leave group" kind="ghost" onPress={() => run(async () => { await chat.leave(id); router.replace('/messages' as never); })} />
      ) : others[0] ? (
        <View style={{ gap: 8 }}>
          <Button label="Show safety number" kind="secondary" icon="lock" onPress={() => showSafety(others[0])} />
          <Button label={`Report ${others[0].name || 'player'}`} kind="ghost" onPress={() => setReporting(others[0].user_id)} />
          <Button label={`Block ${others[0].name || 'player'}`} kind="ghost" onPress={() => run(async () => { await blockPlayer(others[0].user_id); router.replace('/messages' as never); })} />
          <Button label="Delete chat" kind="ghost" onPress={() => run(async () => { await chat.leave(id); router.replace('/messages' as never); })} />
        </View>
      ) : null}

      <ActionSheet visible={!!menuFor} onClose={() => setMenuFor(null)} title={menuFor?.name}
        actions={menuFor ? [
          { icon: 'user', label: 'View profile', onPress: () => router.push(`/player/${menuFor.user_id}` as never) },
          { icon: 'lock', label: 'Show safety number', onPress: () => showSafety(menuFor) },
          ...(c.is_group && c.my_role === 'owner' && menuFor.role === 'member' ? [{ icon: 'shield' as const, label: 'Make admin', onPress: () => run(() => chat.setRole(id, menuFor.user_id, 'admin')) }] : []),
          ...(c.is_group && c.my_role === 'owner' && menuFor.role === 'admin' ? [{ icon: 'shield' as const, label: 'Remove admin role', onPress: () => run(() => chat.setRole(id, menuFor.user_id, 'member')) }, { icon: 'crown' as const, label: 'Make owner', onPress: () => run(() => chat.setRole(id, menuFor.user_id, 'owner')) }] : []),
          ...(c.is_group && admin && menuFor.role !== 'owner' && (c.my_role === 'owner' || menuFor.role === 'member') ? [{ icon: 'x' as const, label: 'Remove from group', danger: true, onPress: () => run(() => chat.removeMember(id, menuFor.user_id), `${menuFor.name} removed. New messages are no longer encrypted for them.`) }] : []),
          { icon: 'ban', label: 'Report', danger: true, onPress: () => setReporting(menuFor.user_id) },
        ] : []} />
      <ReportSheet visible={!!reporting} onClose={() => setReporting(null)} onSubmit={(reason) => report('user', null, reporting!, reason) as Promise<void>} />
    </>
  );
}

import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import * as ImagePicker from 'expo-image-picker';

import { Loading, PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, Chip, Input, Row, Screen, SectionHeader, Toggle, TopBar, Txt } from '@/components/ui';
import { SKILL_PATHS as PATHS } from '@/data/paths';
import { removeAvatar, uploadAvatar } from '@/lib/avatars';
import { useApp } from '@/store/app';
import { useAuth } from '@/lib/session';
import { fetchBlocks, fetchMyProfile, saveMyProfile, unblockPlayer, useLoad, usernameAvailable, type MyProfile, type UsernameStatus } from '@/lib/social';
import { colors } from '@/theme';

/** Public profile and privacy: what others can see, who can message you, presence and receipts. */
export default function PublicProfile() {
  return (
    <Screen>
      <TopBar title="Profile & privacy" />
      <SignedIn>{(me) => <Form me={me} />}</SignedIn>
    </Screen>
  );
}

function Form({ me }: { me: string }) {
  const prof = useLoad(fetchMyProfile, [me]);
  const blocks = useLoad(fetchBlocks, [me]);
  const [edit, setF] = useState<MyProfile | null>(null);
  const f = edit ?? prof.data;
  const [msg, setMsg] = useState<string | null>(null);
  const auth = useAuth();
  // Live check while typing (after a short pause), so "taken" shows before saving. Format and
  // "that's already yours" are decided here; only real availability asks the server.
  const typed = (f?.username ?? '').trim().toLowerCase();
  const local: UsernameStatus | null = !/^[a-z0-9_]{3,20}$/.test(typed) ? 'invalid' : typed === prof.data?.username ? 'yours' : null;
  const [check, setCheck] = useState<{ u: string; st: UsernameStatus | 'offline' } | null>(null);
  useEffect(() => {
    if (local) return;
    let alive = true;
    const t = setTimeout(() => { usernameAvailable(typed).then((st) => { if (alive) setCheck({ u: typed, st }); }, () => { if (alive) setCheck({ u: typed, st: 'offline' }); }); }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [typed, local]);
  if (prof.loading || !f) return <Loading error={prof.error} />;
  const st = local ?? (check?.u === typed ? check.st : 'checking');
  const userNote = st === 'invalid' ? '3–20 characters: lowercase letters, numbers or _' : st === 'taken' ? `@${typed} is taken. Try another.`
    : st === 'reserved' ? `@${typed} is reserved. Try another.` : st === 'available' ? `@${typed} is available` : st === 'yours' ? `This is your username: @${typed}` : st === 'offline' ? 'Couldn’t check right now; it will be checked when you save.' : 'Checking…';
  const userOk = st === 'available' || st === 'yours' || st === 'offline';
  const set = <K extends keyof MyProfile>(k: K, v: MyProfile[K]) => setF({ ...f, [k]: v });

  const save = async () => {
    const u = typed;
    if (!userOk) { setMsg(st === 'checking' ? 'Checking your username… try again in a moment.' : `Username: ${userNote}`); return; }
    const c = (f.country ?? '').trim().toUpperCase();
    if (c && !/^[A-Z]{2}$/.test(c)) { setMsg('Country: two-letter code, e.g. PK, US, GB'); return; }
    try {
      await saveMyProfile(me, { username: u, country: c || null, bio: f.bio.trim().slice(0, 160), share_stats: f.share_stats, private_profile: f.private_profile, dm_policy: f.dm_policy,
        show_online: f.show_online, read_receipts: f.read_receipts, typing_indicators: f.typing_indicators, interests: f.interests, share_achievements: f.share_achievements !== false });
      setMsg('Saved.');
      if (u !== prof.data?.username) auth.refreshProfile().catch(() => {});
    } catch (e) { setMsg((e as Error).message); }
  };
  const toggle = (label: string, sub: string, k: 'share_stats' | 'private_profile' | 'show_online' | 'read_receipts' | 'typing_indicators' | 'share_achievements') => (
    <Row between><View style={{ flex: 1, paddingRight: 10 }}><Txt v="bodyMStrong">{label}</Txt><Txt v="bodyS" color={colors.textTertiary}>{sub}</Txt></View><Toggle label={label} value={f[k] !== false} onChange={(v) => set(k, v)} /></Row>
  );

  return (
    <>
      <PhotoPicker me={me} name={f.name} />
      <View style={{ gap: 6 }}>
        <Input label="Username · unique to you (friends find and @mention you by it)" value={f.username ?? ''} onChangeText={(t) => set('username', t.replace(/\s/g, '').toLowerCase())} placeholder="sam_lifts" />
        <Row gap={6}>
          {(st === 'available' || st === 'yours') && <Icon name="check" size={13} color={colors.success} />}
          <Txt v="caption" color={st === 'available' || st === 'yours' ? colors.success : st === 'checking' || st === 'offline' ? colors.textTertiary : colors.danger} style={{ flex: 1 }}>{userNote}</Txt>
        </Row>
      </View>
      <Input label="Country (for country rankings, optional)" value={f.country ?? ''} onChangeText={(t) => set('country', t)} placeholder="PK" />
      <Input label="Bio" value={f.bio} onChangeText={(t) => set('bio', t)} multiline placeholder="What I’m working on this season" />

      <SectionHeader title="Interests" />
      <Txt v="bodyS" color={colors.textTertiary}>Used on this device to recommend servers. Spirituality stays private unless you pick it.</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PATHS.map((p) => <Chip key={p.id} label={p.name} selected={f.interests.includes(p.id)} onPress={() => set('interests', f.interests.includes(p.id) ? f.interests.filter((x) => x !== p.id) : [...f.interests, p.id].slice(0, 12))} />)}
      </View>

      <SectionHeader title="Visibility" />
      <Card style={{ gap: 14 }}>
        {toggle('Share my stats', 'Level, crest, skills and season XP on your card', 'share_stats')}
        {toggle('Share challenge achievements', 'Post milestones, completions and first place in public challenges to the feed. Notes and proof are never shared.', 'share_achievements')}
        {toggle('Private profile', 'Hide me from rankings, search, feeds and member lists', 'private_profile')}
      </Card>

      <SectionHeader title="Presence & chat" />
      <Card style={{ gap: 14 }}>
        {toggle('Show when I’m online', 'Friends see “online” / “last seen”. Off: nobody does, and you appear offline in servers.', 'show_online')}
        {toggle('Read receipts', 'Off: others won’t see when you’ve read their messages — and you won’t see theirs.', 'read_receipts')}
        {toggle('Typing indicators', 'Off: you don’t send or see “typing…”.', 'typing_indicators')}
        <Txt v="bodyMStrong">Who can message me</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['everyone', 'friends', 'nobody'] as const).map((x) => <Chip key={x} label={x === 'everyone' ? 'Everyone (as requests)' : x === 'friends' ? 'Friends' : 'Nobody'} selected={f.dm_policy === x} onPress={() => set('dm_policy', x)} />)}</View>
      </Card>
      {msg && <Txt v="bodyS" color={msg === 'Saved.' ? colors.accentLight : colors.danger} center>{msg}</Txt>}
      <Button label="Save" onPress={save} />

      <SectionHeader title={`Blocked · ${blocks.data?.length ?? 0}`} />
      {(blocks.data ?? []).length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>You haven’t blocked anyone. Blocked people can’t message, friend, find or see you.</Txt> : (
        <Card style={{ gap: 10 }}>
          {blocks.data!.map((b) => (
            <Row key={b.id} between><Txt v="bodyM">{b.name || 'Player'}</Txt><Pressable hitSlop={8} onPress={async () => { await unblockPlayer(b.id); blocks.reload(); }}><Txt v="bodyS" color={colors.textSecondary}>Unblock</Txt></Pressable></Row>
          ))}
        </Card>
      )}

      <Card onPress={() => router.push('/security' as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name="lock" size={18} color={colors.accentLight} /><View style={{ flex: 1 }}><Txt v="headingS">Encryption & devices</Txt><Txt v="bodyS" color={colors.textTertiary}>How your chats are protected, keys, safety numbers</Txt></View><Icon name="chevR" size={14} color={colors.textTertiary} />
      </Card>
      <Card onPress={() => router.push('/safety' as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name="shield" size={18} color={colors.accentLight} /><View style={{ flex: 1 }}><Txt v="headingS">Safety & community rules</Txt><Txt v="bodyS" color={colors.textTertiary}>Rules, reports, restrictions and appeals</Txt></View><Icon name="chevR" size={14} color={colors.textTertiary} />
      </Card>
      <Txt v="caption" color={colors.textTertiary} center>Tasks, journals, faith and reflections are never shown to anyone.</Txt>
    </>
  );
}

/** Profile picture: visible wherever your profile is visible (hidden when private or blocked). */
function PhotoPicker({ me, name }: { me: string; name: string }) {
  const minor = useApp((s) => s.assessment?.age === '13–17'); // photo features are off for under-18s
  const [v, setV] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (minor) return null;
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6, base64: true, exif: false });
    const a = r.assets?.[0];
    if (r.canceled || !a?.base64) return;
    setBusy(true); setErr(null);
    try { await uploadAvatar(me, a.base64); setV((x) => x + 1); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <PlayerAvatar key={v} name={name || 'Me'} size={88} userId={me} hideLevel />
      <Row gap={16}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={pick}><Txt v="bodyMStrong" color={colors.accent}>{busy ? 'Uploading…' : 'Change picture'}</Txt></Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={async () => { await removeAvatar(me); setV((x) => x + 1); }}><Txt v="bodyS" color={colors.textTertiary}>Remove</Txt></Pressable>
      </Row>
      {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
    </View>
  );
}

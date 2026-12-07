import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { ActionSheet, EditTextSheet, reactionIcon, reactionLabel, ReportSheet } from '@/components/chat-ui';
import { Icon, type IconName } from '@/components/icon';
import { PlayerAvatar } from '@/components/social';
import { Button, Card, Chip, Label, Row, tap, Txt } from '@/components/ui';
import { ago, createPost, deletePost, editPost, photoUrl, react, report, uploadPostPhoto, uploadPostVideo, type Activity, type PostKind, type Visibility } from '@/lib/social';
import { useApp } from '@/store/app';
import { colors, radius, tint, type } from '@/theme';

const REACTS = ['fire', 'strong', 'clap', 'heart'] as const;
export const KIND: Record<string, { icon: IconName; label: string }> = {
  post: { icon: 'message', label: 'Update' }, progress: { icon: 'chart', label: 'Progress' }, question: { icon: 'search', label: 'Question' },
  workout: { icon: 'dumbbell', label: 'Workout' }, learning: { icon: 'book', label: 'Learning' }, habit: { icon: 'flame', label: 'Habit milestone' },
  achievement: { icon: 'star', label: 'Achievement' }, challenge: { icon: 'flag', label: 'Challenge' }, share: { icon: 'share', label: 'Shared' },
  level: { icon: 'bolt', label: 'Level up' }, rank: { icon: 'crown', label: 'New rank' }, boss: { icon: 'swords', label: 'Boss defeated' },
  missions_done: { icon: 'check', label: 'All missions done' }, guild: { icon: 'shield', label: 'Guild' }, joined: { icon: 'users', label: 'Joined' },
  streak: { icon: 'flame', label: 'Streak milestone' },
};
/** Real progress moments get a visual card (badge + headline), not a wall of text. */
const MOMENTS = new Set(['level', 'rank', 'boss', 'missions_done', 'achievement', 'habit', 'streak', 'challenge']);
/** The headline number of a moment, when its text has one ("Level 12", "30-day streak"). */
const bigOf = (kind: string, body: string) => (kind === 'level' ? /Level (\d+)/.exec(body)?.[1] : kind === 'streak' || kind === 'habit' ? /(\d+)-(?:day|week)/.exec(body)?.[1] : undefined);
const VIS: { id: Visibility; label: string; icon: IconName }[] = [{ id: 'friends', label: 'Friends', icon: 'users' }, { id: 'public', label: 'Everyone', icon: 'globe' }, { id: 'private', label: 'Only me', icon: 'lock' }];

const isVideo = (p: string) => /\.(mp4|mov)$/.test(p);

/** A post's photo or video (private bucket, short-lived signed URL). */
export function PostMedia({ path }: { path: string }) {
  return isVideo(path) ? <PostVideo path={path} /> : <PostPhoto path={path} />;
}

function PostVideo({ path }: { path: string }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => { photoUrl(path).then(setUri); }, [path]);
  return <View style={{ height: 260, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#000' }}>{uri && <VideoPlayerView uri={uri} />}</View>;
}
function VideoPlayerView({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = false; p.muted = false; });
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width: '100%', height: '100%' }} accessibilityLabel="Post video" />;
}

export function PostPhoto({ path, height = 220 }: { path: string; height?: number }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => { photoUrl(path).then(setUri); }, [path]);
  return <View style={{ height, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.bgRaised }}>{uri && <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityLabel="Post photo" />}</View>;
}

export function PostCard({ a, me, onChange, detail }: { a: Activity; me: string; onChange: () => void; detail?: boolean }) {
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(false);
  const canEdit = a.user_id === me && !['level', 'rank', 'boss', 'missions_done', 'guild', 'joined'].includes(a.kind);
  // Optimistic reaction state, reset whenever fresh data for the post arrives.
  const [base, setBase] = useState(a);
  const [local, setLocal] = useState<{ mine: string | null; counts: Record<string, number> } | null>(null);
  if (base !== a) { setBase(a); setLocal(null); }
  const mine = local ? local.mine : a.my_reaction;
  const counts = local ? local.counts : a.reactions;
  const [err, setErr] = useState<string | null>(null);
  const k = KIND[a.kind] ?? KIND.post;
  const toggle = async (e: string) => {
    tap();
    const next = mine === e ? null : e;
    const n = { ...counts }; if (mine) n[mine] = Math.max(0, (n[mine] ?? 1) - 1); if (next) n[next] = (n[next] ?? 0) + 1;
    setLocal({ mine: next, counts: n });
    await react(me, a.id, next).catch(() => {});
  };
  return (
    <Card>
      <Row gap={10}>
        <Pressable accessibilityLabel={`${a.name}'s profile`} onPress={() => router.push(`/player/${a.user_id}` as never)}><PlayerAvatar name={a.name || 'P'} crest={a.crest} size={38} userId={a.user_id} /></Pressable>
        <View style={{ flex: 1 }}>
          <Txt v="bodyMStrong" numberOfLines={1}>{a.user_id === me ? 'You' : a.name || 'Player'}</Txt>
          <Row gap={6}><Icon name={k.icon} size={11} color={colors.textTertiary} /><Txt v="caption" color={colors.textTertiary}>{k.label} · {ago(a.created_at)}{a.visibility === 'private' ? ' · only you' : a.visibility === 'public' ? ' · public' : ''}{a.data?.edited_at ? ' · edited' : ''}</Txt></Row>
        </View>
        <Pressable accessibilityLabel="Post options" hitSlop={10} onPress={() => setMenu(true)}><Icon name="more" size={18} color={colors.textTertiary} /></Pressable>
      </Row>
      {MOMENTS.has(a.kind) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: radius.lg, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.borderStrong }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: tint(colors.steel, 0.16), borderWidth: 1, borderColor: tint(colors.steel, 0.5), alignItems: 'center', justifyContent: 'center' }}>
            {bigOf(a.kind, a.body) ? <Txt v="hudM" color={colors.textPrimary}>{bigOf(a.kind, a.body)}</Txt> : <Icon name={k.icon} size={22} color={colors.steel} />}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt v="hudS" color={colors.accentLight}>{k.label.toUpperCase()}</Txt>
            <Txt v="headingS" selectable>{a.body}</Txt>
          </View>
        </View>
      ) : <Txt v="bodyL" selectable>{a.body}</Txt>}
      {a.media.map((m) => <PostMedia key={m} path={m} />)}
      {a.shared_from && (
        <Pressable onPress={() => router.push(`/activity/${a.shared_from}` as never)} style={{ padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.bgSurface, gap: 4 }}>
          <Txt v="caption" color={colors.textTertiary}>{a.shared_name ?? 'Original post'}</Txt>
          <Txt v="bodyM" numberOfLines={4}>{a.shared_body ?? 'This post is no longer available.'}</Txt>
        </Pressable>
      )}
      <Row gap={8}>
        {REACTS.map((r) => (
          <Pressable key={r} accessibilityLabel={`React: ${reactionLabel(r)}`} accessibilityState={{ selected: mine === r }} hitSlop={4} onPress={() => toggle(r)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, height: 28, borderRadius: 14, backgroundColor: mine === r ? colors.accentSoft : 'transparent', borderWidth: 1, borderColor: mine === r ? colors.accent : 'transparent' }}>
            <Icon name={reactionIcon(r)} size={14} color={mine === r ? colors.accent : colors.textTertiary} />{!!counts[r] && <Txt v="caption" color={colors.textSecondary}>{counts[r]}</Txt>}
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        {!detail && <Pressable accessibilityLabel={`${a.comments} comments`} hitSlop={8} onPress={() => router.push(`/activity/${a.id}` as never)}><Row gap={4}><Icon name="message" size={15} color={colors.textTertiary} /><Txt v="caption" color={colors.textTertiary}>{a.comments || 'Reply'}</Txt></Row></Pressable>}
      </Row>
      {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={[
        ...(a.visibility === 'public' && a.user_id !== me ? [{ icon: 'share' as const, label: 'Share to my followers', onPress: () => createPost('share', `Sharing ${a.name}'s post`, 'public', [], a.id).then(onChange, (e: Error) => setErr(e.message)) }] : []),
        { icon: 'user', label: 'View profile', onPress: () => router.push(`/player/${a.user_id}` as never) },
        ...(canEdit ? [{ icon: 'edit' as const, label: 'Edit post', onPress: () => setEditing(true) }] : []),
        ...(a.user_id === me ? [{ icon: 'x' as const, label: 'Delete post', danger: true, onPress: () => deletePost(a.id).then(onChange, (e: Error) => setErr(e.message)) }]
          : [{ icon: 'ban' as const, label: 'Report post', danger: true, onPress: () => setReporting(true) }]),
      ]} />
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} onSubmit={(reason) => report('activity', a.id, null, reason) as Promise<void>} />
      <EditTextSheet visible={editing} onClose={() => setEditing(false)} title="Edit post" initial={a.body} onSave={async (t) => { await editPost(a.id, t); onChange(); }} />
    </Card>
  );
}

/** Write a post: type, text, optional photo, audience. Encourages useful updates over noise. */
export function PostComposer({ me, onPosted, compact, initialKind }: { me: string; onPosted: () => void; compact?: boolean; initialKind?: PostKind }) {
  const [open, setOpen] = useState(!compact);
  const [kind, setKind] = useState<PostKind>(initialKind ?? 'progress');
  const myName = useApp((s) => s.profile.name) || 'You';
  const [body, setBody] = useState('');
  const [vis, setVis] = useState<Visibility>('friends');
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [video, setVideo] = useState<{ uri: string; mime: string; seconds: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const minor = useApp((s) => s.assessment?.age === '13–17'); // photo features are off for under-18s
  if (!open) {
    return (
      <View style={{ gap: 12, padding: 12, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Write a post" onPress={() => { tap(); setOpen(true); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <PlayerAvatar name={myName} size={36} userId={me} hideLevel />
          <View style={{ flex: 1, minWidth: 0, height: 40, borderRadius: radius.pill, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle }}>
            <Txt v="bodyM" color={colors.textTertiary} numberOfLines={1}>Share a win or ask for advice…</Txt>
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {([['progress', 'bolt', 'Progress'], ['question', 'message', 'Ask'], ['workout', 'dumbbell', 'Workout']] as const).map(([k, icon, label]) => (
            <Pressable key={k} accessibilityRole="button" accessibilityLabel={`New ${label.toLowerCase()} post`} onPress={() => { tap(); setKind(k); setOpen(true); }}
              style={({ pressed }) => ({ flex: 1, minWidth: 0, height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.pill, backgroundColor: pressed ? colors.bgRaised : colors.bgElevated })}>
              <Icon name={icon} size={14} color={colors.textSecondary} /><Label v="bodyS" color={colors.textSecondary} style={{ flexShrink: 1 }}>{label}</Label>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.6, exif: false });
    const a = r.assets?.[0];
    if (!r.canceled && a?.base64) { setPhoto({ uri: a.uri, base64: a.base64 }); setVideo(null); }
  };
  const pickVideo = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], videoMaxDuration: 60, quality: 0.7 });
    const a = r.assets?.[0];
    if (r.canceled || !a) return;
    const seconds = (a.duration ?? 0) / 1000;
    if (seconds > 61) { setErr('Videos can be up to 60 seconds.'); return; }
    if ((a.fileSize ?? 0) > 50 * 1024 * 1024) { setErr('Videos can be up to 50 MB.'); return; }
    setErr(null); setPhoto(null);
    setVideo({ uri: a.uri, mime: a.mimeType ?? 'video/mp4', seconds });
  };
  const post = async () => {
    setBusy(true); setErr(null);
    try {
      const media = photo ? [await uploadPostPhoto(me, photo.base64)] : video ? [await uploadPostVideo(me, video.uri, video.mime)] : [];
      await createPost(kind, body.trim(), vis, media);
      setBody(''); setPhoto(null); setVideo(null); if (compact) setOpen(false);
      onPosted();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(['progress', 'question', 'workout', 'learning', 'habit', 'post'] as const).map((k) => <Chip key={k} label={KIND[k].label} selected={kind === k} onPress={() => setKind(k)} />)}
      </View>
      <TextInput maxFontSizeMultiplier={1.3} value={body} onChangeText={setBody} multiline maxLength={500} placeholder={kind === 'question' ? 'What do you want advice on?' : kind === 'workout' ? 'What did you train? Any PRs?' : 'What moved forward today?'}
        placeholderTextColor={colors.textTertiary} accessibilityLabel="Post text" style={[type.bodyL, { minHeight: 80, maxHeight: 180, color: colors.textPrimary, padding: 14, borderRadius: radius.lg, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.glassBorder, textAlignVertical: 'top' }]} />
      {photo && (
        <View>
          <Image source={{ uri: photo.uri }} style={{ height: 160, borderRadius: radius.lg }} contentFit="cover" />
          <Pressable accessibilityLabel="Remove photo" onPress={() => setPhoto(null)} style={{ position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14} /></Pressable>
        </View>
      )}
      {video && (
        <Row gap={10} style={{ padding: 10, borderRadius: radius.lg, backgroundColor: colors.bgSurface }}>
          <Icon name="image" size={16} color={colors.textSecondary} /><Txt v="bodyS" style={{ flex: 1 }}>Video · {Math.round(video.seconds)} s</Txt>
          <Pressable accessibilityLabel="Remove video" onPress={() => setVideo(null)}><Icon name="x" size={14} color={colors.textTertiary} /></Pressable>
        </Row>
      )}
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {VIS.map((v) => (
          <Pressable key={v.id} accessibilityRole="radio" accessibilityState={{ selected: vis === v.id }} onPress={() => setVis(v.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 30, borderRadius: radius.pill, borderWidth: 1, borderColor: vis === v.id ? colors.accent : colors.glassBorder, backgroundColor: vis === v.id ? colors.accentSoft : 'transparent' }}>
            <Icon name={v.icon} size={12} color={vis === v.id ? colors.accent : colors.textTertiary} /><Txt v="caption" color={vis === v.id ? colors.textPrimary : colors.textTertiary}>{v.label}</Txt>
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        {!minor && <Pressable accessibilityLabel="Add a photo" onPress={pick} hitSlop={6}><Icon name="image" size={20} color={colors.textSecondary} /></Pressable>}
        {!minor && <Pressable accessibilityLabel="Add a video" onPress={pickVideo} hitSlop={6}><Txt v="bodyS" color={colors.textSecondary}>Add video</Txt></Pressable>}
      </Row>
      {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
      <Row gap={8}>
        {compact && <Button label="Cancel" kind="ghost" style={{ flex: 1 }} onPress={() => setOpen(false)} />}
        <Button label={busy ? (video ? 'Uploading video…' : 'Posting…') : 'Post'} disabled={!body.trim() || busy} style={{ flex: 1 }} onPress={post} />
      </Row>
      <Txt v="caption" color={colors.textTertiary}>Posts are not end-to-end encrypted — they’re visible to the audience you choose and to moderators if reported.</Txt>
    </Card>
  );
}

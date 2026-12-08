import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ContextTag, KIND, type PostContext } from '@/components/feed';
import { Icon, type IconName } from '@/components/icon';
import { ask, Sheet } from '@/components/sheet';
import { PlayerAvatar, SignedIn } from '@/components/social';
import { success, tap, Txt } from '@/components/ui';
import { ACHIEVEMENTS } from '@/data/content';
import * as ch from '@/lib/challenges';
import { dateKey } from '@/lib/dates';
import { useAuth } from '@/lib/session';
import { createPost, postsChanged, uploadPostPhoto, uploadPostVideo, useLoad, type PostKind, type Visibility } from '@/lib/social';
import { track } from '@/lib/telemetry';
import { levelFromXp } from '@/lib/xp';
import { rankOf, streak, totalXp, useApp } from '@/store/app';
import { colors, gutter, radius, type } from '@/theme';

const TYPES: PostKind[] = ['progress', 'post', 'question', 'workout', 'learning'];
const AUDIENCE: { id: Visibility; label: string; icon: IconName; hint: string }[] = [
  { id: 'friends', label: 'Friends', icon: 'users', hint: 'Only your friends see it' },
  { id: 'public', label: 'Everyone', icon: 'globe', hint: 'Anyone in the community' },
  { id: 'private', label: 'Only me', icon: 'lock', hint: 'A private note on your profile' },
];
const PLACEHOLDER: Partial<Record<PostKind, string>> = {
  progress: 'What moved forward today?', question: 'What do you want advice on?', workout: 'What did you train? Any PRs?', learning: 'What did you learn?', post: 'Write a caption…',
};

type Photo = { uri: string; base64: string };
type Video = { uri: string; mime: string; seconds: number };

/**
 * Create, the way people already know it: pick photos or a video (optional), write a caption, add what
 * it's about (a level, an achievement, a challenge — only if you choose), pick who sees it, preview, share.
 * Nothing from habits, quit counters or private notes is ever added for you.
 */
export default function NewPost() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top }}>
      <SignedIn>{(me) => <Create me={me} />}</SignedIn>
    </View>
  );
}

function Create({ me }: { me: string }) {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ kind?: string }>();
  const auth = useAuth();
  const minor = useApp((s) => s.assessment?.age === '13–17'); // photo and video sharing is off for under-18s
  const [kind, setKind] = useState<PostKind>(TYPES.includes(params.kind as PostKind) ? (params.kind as PostKind) : 'progress');
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [video, setVideo] = useState<Video | null>(null);
  const [vis, setVis] = useState<Visibility>('friends');
  const [context, setContext] = useState<PostContext | null>(null);
  const [picking, setPicking] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const name = auth.profile?.name || 'You';
  const dirty = !!(body.trim() || photos.length || video || context);
  // A photo, video or chosen moment can carry the post on its own; the server needs some text, so we add a short one.
  const caption = body.trim() || (context ? context.label : photos.length || video ? KIND[kind]?.label ?? 'Update' : '');
  const can = !!caption && !busy;

  const close = async () => {
    if (dirty && !(await ask({ title: 'Discard this post?', body: 'What you wrote and picked will be lost.', confirm: 'Discard', destructive: true }))) return;
    if (router.canGoBack()) router.back(); else router.replace('/community' as never);
  };
  const pickPhotos = async () => {
    tap();
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.7, exif: false, allowsMultipleSelection: true, selectionLimit: 4 - photos.length });
    if (r.canceled) return;
    const add = (r.assets ?? []).filter((a) => a.base64).map((a) => ({ uri: a.uri, base64: a.base64! }));
    setPhotos((p) => [...p, ...add].slice(0, 4)); setVideo(null); setErr(null);
  };
  const pickVideo = async () => {
    tap();
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], videoMaxDuration: 60, quality: 0.7 });
    const a = r.assets?.[0];
    if (r.canceled || !a) return;
    const seconds = (a.duration ?? 0) / 1000;
    if (seconds > 61) { setErr('Videos can be up to 60 seconds.'); return; }
    if ((a.fileSize ?? 0) > 50 * 1024 * 1024) { setErr('Videos can be up to 50 MB.'); return; }
    setErr(null); setPhotos([]);
    setVideo({ uri: a.uri, mime: a.mimeType ?? 'video/mp4', seconds });
  };
  const share = async () => {
    setErr(null);
    try {
      setBusy(photos.length ? 'Uploading photos…' : video ? 'Uploading video…' : 'Sharing…');
      const media: string[] = [];
      for (const p of photos) media.push(await uploadPostPhoto(me, p.base64));
      if (video) media.push(await uploadPostVideo(me, video.uri, video.mime));
      setBusy('Sharing…');
      await createPost(kind, caption, vis, media, null, context ? { context } : {});
      track('post_create', { kind, media: media.length, context: context?.type ?? null, audience: vis });
      success();
      postsChanged();
      if (router.canGoBack()) router.back(); else router.replace('/community' as never);
    } catch (e) { setErr((e as Error).message); setBusy(null); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      {/* Header: close · title · Share */}
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={close} style={s.headBtn}><Icon name="x" size={22} /></Pressable>
        <Txt v="headingM" style={{ flex: 1, textAlign: 'center' }}>{preview ? 'Preview' : 'New post'}</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel="Share post" disabled={!can} onPress={share} hitSlop={10}
          style={{ height: 36, paddingHorizontal: 16, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: can ? colors.accent : colors.bgElevated }}>
          {busy ? <ActivityIndicator size="small" color={colors.textOnAccent} /> : <Txt v="bodyMStrong" color={can ? colors.textOnAccent : colors.textTertiary}>Share</Txt>}
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: gutter, paddingBottom: insets.bottom + 32, gap: 20 }} keyboardShouldPersistTaps="handled">
        {preview ? (
          <PreviewPost name={name} me={me} body={caption} photos={photos} video={video} context={context} kind={kind} vis={vis} />
        ) : (
          <>
            {/* Media */}
            {!minor && (photos.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -gutter }} contentInset={{ left: gutter }}>
                <View style={{ width: gutter - 8 }} />
                {photos.map((p, i) => (
                  <View key={p.uri + i}>
                    <Image source={{ uri: p.uri }} style={{ width: photos.length === 1 ? 260 : 180, height: photos.length === 1 ? 325 : 225, borderRadius: radius.lg }} contentFit="cover" accessibilityLabel={`Photo ${i + 1}`} />
                    <Pressable accessibilityRole="button" accessibilityLabel={`Remove photo ${i + 1}`} onPress={() => setPhotos((l) => l.filter((_, j) => j !== i))} style={s.remove}><Icon name="x" size={14} /></Pressable>
                  </View>
                ))}
                {photos.length < 4 && (
                  <Pressable accessibilityRole="button" accessibilityLabel="Add another photo" onPress={pickPhotos} style={[s.addMore, { height: photos.length === 1 ? 325 : 225 }]}>
                    <Icon name="plus" size={22} color={colors.textSecondary} /><Txt v="caption" color={colors.textSecondary}>{4 - photos.length} more</Txt>
                  </Pressable>
                )}
                <View style={{ width: gutter - 8 }} />
              </ScrollView>
            ) : video ? (
              <View style={s.videoRow}>
                <View style={s.iconCircle}><Icon name="play" size={18} /></View>
                <View style={{ flex: 1 }}><Txt v="bodyMStrong">Video</Txt><Txt v="bodyS" color={colors.textTertiary}>{Math.round(video.seconds)} seconds · uploads when you share</Txt></View>
                <Pressable accessibilityRole="button" accessibilityLabel="Remove video" hitSlop={8} onPress={() => setVideo(null)}><Icon name="x" size={18} color={colors.textTertiary} /></Pressable>
              </View>
            ) : (
              <View style={s.mediaEmpty}>
                <Icon name="image" size={30} color={colors.textSecondary} />
                <Txt v="headingS">Add photos or a video</Txt>
                <Txt v="bodyS" color={colors.textTertiary} center>Up to 4 photos, or one video up to 60 seconds. Optional.</Txt>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                  <Pressable accessibilityRole="button" onPress={pickPhotos} style={s.mediaBtn}><Icon name="image" size={16} color={colors.textOnAccent} /><Txt v="bodyMStrong" color={colors.textOnAccent}>Photos</Txt></Pressable>
                  <Pressable accessibilityRole="button" onPress={pickVideo} style={[s.mediaBtn, { backgroundColor: colors.bgElevated }]}><Icon name="play" size={15} /><Txt v="bodyMStrong">Video</Txt></Pressable>
                </View>
              </View>
            ))}

            {/* Caption */}
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <PlayerAvatar name={name} size={36} userId={me} hideLevel />
              <View style={{ flex: 1, gap: 4 }}>
                <TextInput value={body} onChangeText={setBody} multiline maxLength={500} autoFocus={minor || undefined} maxFontSizeMultiplier={1.3}
                  placeholder={PLACEHOLDER[kind] ?? 'Write a caption…'} placeholderTextColor={colors.textTertiary} accessibilityLabel="Caption"
                  style={[type.bodyL, { minHeight: 72, maxHeight: 200, color: colors.textPrimary, paddingTop: 6, textAlignVertical: 'top' }]} />
                {body.length > 400 && <Txt v="caption" color={colors.textTertiary} style={{ textAlign: 'right' }}>{body.length}/500</Txt>}
              </View>
            </View>

            {/* Type */}
            <View style={{ gap: 8 }}>
              <Txt v="caption" color={colors.textTertiary}>WHAT KIND OF POST</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {TYPES.map((k) => {
                  const on = k === kind;
                  return (
                    <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { tap(); setKind(k); }}
                      style={[s.chip, on && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
                      <Icon name={KIND[k].icon} size={14} color={on ? colors.textOnAccent : colors.textSecondary} />
                      <Txt v="bodyS" color={on ? colors.textOnAccent : colors.textSecondary}>{k === 'post' ? 'Update' : KIND[k].label}</Txt>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Settings rows, like Instagram's list under the caption */}
            <View style={s.list}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Pressable accessibilityRole="button" onPress={() => { tap(); setPicking(true); }} style={({ pressed }) => [s.listRow, { flex: 1, paddingRight: context ? 4 : 14 }, pressed && { backgroundColor: colors.bgElevated }]}>
                  <Icon name="star" size={19} color={colors.textSecondary} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt v="bodyMStrong">Add progress</Txt>
                    <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{context ? context.label : 'A level, achievement, challenge or streak'}</Txt>
                  </View>
                  {!context && <Icon name="chevR" size={16} color={colors.textTertiary} />}
                </Pressable>
                {context && <Pressable accessibilityRole="button" accessibilityLabel="Remove progress" hitSlop={10} onPress={() => setContext(null)} style={{ padding: 14 }}><Icon name="x" size={16} color={colors.textTertiary} /></Pressable>}
              </View>
              <View style={s.sep} />
              <View style={[s.listRow, { alignItems: 'flex-start' }]}>
                <Icon name={AUDIENCE.find((a) => a.id === vis)!.icon} size={19} color={colors.textSecondary} />
                <View style={{ flex: 1, gap: 10 }}>
                  <View><Txt v="bodyMStrong">Who can see this</Txt><Txt v="bodyS" color={colors.textTertiary}>{AUDIENCE.find((a) => a.id === vis)!.hint}</Txt></View>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {AUDIENCE.map((a) => {
                      const on = a.id === vis;
                      return (
                        <Pressable key={a.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { tap(); setVis(a.id); }}
                          style={[s.chip, { flex: 1, justifyContent: 'center', paddingHorizontal: 6 }, on && { backgroundColor: colors.accentSoft, borderColor: colors.steel }]}>
                          <Txt v="bodyS" color={on ? colors.textPrimary : colors.textSecondary} numberOfLines={1}>{a.label}</Txt>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </View>
            </View>
            {context && <ContextTag c={context} />}
          </>
        )}

        {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
        {busy && <Txt v="bodyS" color={colors.textSecondary} center>{busy}</Txt>}

        <Pressable accessibilityRole="button" disabled={!caption} onPress={() => { tap(); setPreview(!preview); }}
          style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingHorizontal: 18, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, opacity: caption ? 1 : 0.4 }}>
          <Icon name={preview ? 'edit' : 'eye'} size={16} color={colors.textSecondary} /><Txt v="bodyMStrong" color={colors.textSecondary}>{preview ? 'Back to editing' : 'Preview'}</Txt>
        </Pressable>
        <Txt v="caption" color={colors.textTertiary} center>Only what you add here is shared. Habits, quit counters and private notes never are. Posts aren’t end-to-end encrypted; moderators can see reported posts.</Txt>
      </ScrollView>

      <ContextPicker visible={picking} onClose={() => setPicking(false)} onPick={(c) => { setContext(c); setPicking(false); if (c.type === 'challenge' || c.type === 'level' || c.type === 'achievement') setKind('progress'); }} />
    </KeyboardAvoidingView>
  );
}

/** What you can attach: only progress you choose. Read from this phone and your challenges. */
function ContextPicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (c: PostContext) => void }) {
  const s = useApp();
  const challenges = useLoad(() => (visible ? ch.history().catch(() => []) : Promise.resolve([])), [visible]);
  const lv = levelFromXp(totalXp(s)).level;
  const rank = rankOf(s).rank.name;
  const days = streak(s);
  const today = dateKey();
  const missions = s.xp.filter((e) => e.date === today && ['habit', 'task', 'routine'].includes(e.source)).length;
  const recent = Object.entries(s.achievements).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([id]) => ACHIEVEMENTS.find((x) => x.id === id)).filter(Boolean) as { id: string; name: string }[];
  const active = (challenges.data ?? []).filter((c) => c.state === 'active' || c.state === 'completed').slice(0, 5);
  return (
    <Sheet visible={visible} onClose={onClose} title="Add progress" subtitle="Pick one. Only this label is shared." maxHeight={0.8}>
      <PickRow onPick={onPick} icon="bolt" title={`Level ${lv}`} sub={rank} c={{ type: 'level', label: `Level ${lv} · ${rank}` }} />
      {days > 1 && <PickRow onPick={onPick} icon="flame" title={`${days}-day streak`} c={{ type: 'streak', label: `${days}-day streak` }} />}
      {missions > 0 && <PickRow onPick={onPick} icon="check" title={`${missions} mission${missions === 1 ? '' : 's'} done today`} sub="Just the number — no mission names" c={{ type: 'mission', label: `${missions} mission${missions === 1 ? '' : 's'} done today` }} />}
      {active.length > 0 && <Txt v="caption" color={colors.textTertiary} style={{ marginTop: 8 }}>CHALLENGES</Txt>}
      {active.map((c) => (
        <PickRow onPick={onPick} key={c.id} icon="flag" title={c.title} sub={c.state === 'completed' ? 'Completed' : `Day ${c.done} of ${c.required}`}
          c={{ type: 'challenge', ref: c.id, label: c.state === 'completed' ? `Completed · ${c.title}` : `Day ${c.done} of ${c.required} · ${c.title}` }} />
      ))}
      {recent.length > 0 && <Txt v="caption" color={colors.textTertiary} style={{ marginTop: 8 }}>ACHIEVEMENTS</Txt>}
      {recent.map((a) => <PickRow onPick={onPick} key={a.id} icon="star" title={a.name} c={{ type: 'achievement', ref: a.id, label: a.name }} />)}
    </Sheet>
  );
}

function PickRow({ icon, title, sub, c, onPick }: { icon: IconName; title: string; sub?: string; c: PostContext; onPick: (c: PostContext) => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => { tap(); onPick(c); }} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4, borderRadius: radius.md }, pressed && { backgroundColor: colors.bgElevated }]}>
      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={17} color={colors.steel} /></View>
      <View style={{ flex: 1, minWidth: 0 }}><Txt v="bodyMStrong" numberOfLines={1}>{title}</Txt>{sub ? <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{sub}</Txt> : null}</View>
    </Pressable>
  );
}

/** How the post will look in the feed (local files; nothing is uploaded until you share). */
function PreviewPost({ name, me, body, photos, video, context, kind, vis }: { name: string; me: string; body: string; photos: Photo[]; video: Video | null; context: PostContext | null; kind: PostKind; vis: Visibility }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <PlayerAvatar name={name} size={36} userId={me} hideLevel />
        <View style={{ flex: 1 }}>
          <Txt v="bodyMStrong">You <Txt v="bodyS" color={colors.textTertiary}>· now</Txt></Txt>
          <Txt v="caption" color={colors.textTertiary}>{[kind !== 'post' ? KIND[kind].label : null, vis === 'private' ? 'Only you' : vis === 'friends' ? 'Friends' : null].filter(Boolean).join(' · ')}</Txt>
        </View>
      </View>
      {photos[0] && <Image source={{ uri: photos[0].uri }} style={{ marginHorizontal: -gutter, aspectRatio: 4 / 5 }} contentFit="cover" />}
      {photos.length > 1 && <Txt v="caption" color={colors.textTertiary} center>1 of {photos.length} — swipe in the feed</Txt>}
      {video && <View style={[s.videoRow, { justifyContent: 'center' }]}><Icon name="play" size={18} /><Txt v="bodyS" color={colors.textSecondary}>Video · {Math.round(video.seconds)} s</Txt></View>}
      <View style={{ flexDirection: 'row', gap: 18 }}>
        <Icon name="heart" size={25} strokeWidth={1.8} /><Icon name="message" size={24} strokeWidth={1.8} /><Icon name="send" size={23} strokeWidth={1.8} /><View style={{ flex: 1 }} /><Icon name="bookmark" size={23} strokeWidth={1.8} />
      </View>
      {context && <ContextTag c={context} />}
      <Txt v="bodyM"><Txt v="bodyMStrong">You </Txt>{body}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  headBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  mediaEmpty: { alignItems: 'center', gap: 6, paddingVertical: 28, paddingHorizontal: 16, borderRadius: radius.xl, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: colors.bgSurface },
  mediaBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: colors.accent },
  remove: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
  addMore: { width: 110, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', gap: 4 },
  videoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
  list: { borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 14 },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderSubtle, marginLeft: 47 },
});

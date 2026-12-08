import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, View } from 'react-native';

import { ActionSheet, EditTextSheet, ReportSheet } from '@/components/chat-ui';
import { Icon, type IconName } from '@/components/icon';
import { ask, Sheet } from '@/components/sheet';
import { PlayerAvatar } from '@/components/social';
import { success, tap, Txt } from '@/components/ui';
import { sendTo } from '@/lib/chat';
import {
  addComment, ago, blockPlayer, createPost, deletePost, editPost, fetchFeedExtras, fetchFriends, photoUrl, socialFeatures, postsChanged, react, report, savePost, useLoad,
  type Activity, type CommentPreview, type PostKind,
} from '@/lib/social';
import { useApp } from '@/store/app';
import { colors, gutter, radius, tint } from '@/theme';

export const KIND: Record<string, { icon: IconName; label: string }> = {
  post: { icon: 'message', label: 'Update' }, progress: { icon: 'chart', label: 'Progress' }, question: { icon: 'search', label: 'Question' },
  workout: { icon: 'dumbbell', label: 'Workout' }, learning: { icon: 'book', label: 'Learning' }, habit: { icon: 'flame', label: 'Habit milestone' },
  achievement: { icon: 'star', label: 'Achievement' }, challenge: { icon: 'flag', label: 'Challenge' }, share: { icon: 'share', label: 'Shared' },
  level: { icon: 'bolt', label: 'Level up' }, rank: { icon: 'crown', label: 'New rank' }, boss: { icon: 'swords', label: 'Boss defeated' },
  missions_done: { icon: 'check', label: 'All missions done' }, guild: { icon: 'shield', label: 'Guild' }, joined: { icon: 'users', label: 'Joined' },
  streak: { icon: 'flame', label: 'Streak milestone' },
};
/** Real progress moments get a visual block (badge + headline) instead of a wall of text. */
const MOMENTS = new Set(['level', 'rank', 'boss', 'missions_done', 'achievement', 'habit', 'streak', 'challenge']);
const AUTO = ['level', 'rank', 'boss', 'missions_done', 'guild', 'joined'];
/** The headline number of a moment, when its text has one ("Level 12", "30-day streak"). */
const bigOf = (kind: string, body: string) => (kind === 'level' ? /Level (\d+)/.exec(body)?.[1] : kind === 'streak' || kind === 'habit' ? /(\d+)-(?:day|week)/.exec(body)?.[1] : undefined);
const isVideo = (p: string) => /\.(mp4|mov)$/.test(p);
const CHEERS = ['Congrats!', 'Let’s go!', 'Proud of you'];

/** What the author attached in Create ("Level 12", "Day 9 of 30 · Cold mornings"). Always chosen by them. */
export type PostContext = { type: 'level' | 'achievement' | 'challenge' | 'mission' | 'streak' | 'rank'; label: string; ref?: string };
const CONTEXT_ICON: Record<PostContext['type'], IconName> = { level: 'bolt', achievement: 'star', challenge: 'flag', mission: 'check', streak: 'flame', rank: 'crown' };
export function ContextTag({ c }: { c: PostContext }) {
  return (
    <Pressable disabled={c.type !== 'challenge' || !c.ref} accessibilityRole={c.type === 'challenge' && c.ref ? 'link' : undefined} onPress={() => router.push(`/event/${c.ref}` as never)}
      style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: tint(colors.steel, 0.25) }}>
      <Icon name={CONTEXT_ICON[c.type] ?? 'star'} size={13} color={colors.steel} />
      <Txt v="bodyS" color={colors.textPrimary} numberOfLines={1}>{c.label}</Txt>
    </Pressable>
  );
}

// ---- Media -----------------------------------------------------------------------------------------
/** One photo or video of a post (private bucket, short-lived signed URL), sized to its own shape. */
export function PostMedia({ path, width, onDoubleTap }: { path: string; width?: number; onDoubleTap?: () => void }) {
  return isVideo(path) ? <PostVideo path={path} width={width} /> : <PostPhoto path={path} width={width} onDoubleTap={onDoubleTap} />;
}

function PostVideo({ path, width }: { path: string; width?: number }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => { photoUrl(path).then(setUri); }, [path]);
  return <View style={{ width, aspectRatio: 4 / 5, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>{uri ? <VideoPlayerView uri={uri} /> : <ActivityIndicator color={colors.textTertiary} />}</View>;
}
function VideoPlayerView({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = false; p.muted = false; });
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width: '100%', height: '100%' }} accessibilityLabel="Post video" />;
}

export function PostPhoto({ path, width, height, onDoubleTap }: { path: string; width?: number; height?: number; onDoubleTap?: () => void }) {
  const [uri, setUri] = useState<string | null>(null);
  // Instagram's rule: keep the photo's own shape, between 4:5 portrait and 1.91:1 landscape.
  const [ratio, setRatio] = useState(1);
  const last = useRef(0);
  useEffect(() => { photoUrl(path).then(setUri); }, [path]);
  return (
    <Pressable accessible={false} onPress={() => { const now = Date.now(); if (now - last.current < 300) { last.current = 0; onDoubleTap?.(); } else last.current = now; }}
      style={{ width, height, aspectRatio: height ? undefined : ratio, backgroundColor: colors.bgSurface }}>
      {uri && <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} accessibilityLabel="Post photo"
        onLoad={(e) => { const { width: w, height: h } = e.source; if (w && h) setRatio(Math.min(1.91, Math.max(0.8, w / h))); }} />}
    </Pressable>
  );
}

/** Up to four photos/videos, swiped sideways, edge to edge. */
function MediaStrip({ media, onDoubleTap, bleed }: { media: string[]; onDoubleTap: () => void; bleed: boolean }) {
  const [w, setW] = useState(0);
  const [page, setPage] = useState(0);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ marginHorizontal: bleed ? -gutter : 0, borderRadius: bleed ? 0 : radius.lg, overflow: 'hidden' }}>
      {w > 0 && (media.length === 1 ? <PostMedia path={media[0]} width={w} onDoubleTap={onDoubleTap} /> : (
        <>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))}>
            {media.map((m) => <View key={m} style={{ width: w, aspectRatio: 4 / 5 }}>{isVideo(m) ? <PostMedia path={m} width={w} /> : <PostPhoto path={m} width={w} height={w * 1.25} onDoubleTap={onDoubleTap} />}</View>)}
          </ScrollView>
          <View style={{ position: 'absolute', top: 10, right: 10, paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center' }}>
            <Txt v="caption">{page + 1}/{media.length}</Txt>
          </View>
        </>
      ))}
    </View>
  );
}

/** Saved flags and comment previews for whatever posts are on screen, fetched once per post. */
export function useFeedExtras(rows: Activity[]) {
  const [extras, setExtras] = useState<Record<number, Extra>>({});
  const asked = useRef(new Set<number>());
  const [gen, setGen] = useState(0);
  const key = rows.map((r) => `${r.id}:${r.comments}`).join(',');
  useEffect(() => {
    const ids = rows.filter((r) => !asked.current.has(r.id)).map((r) => r.id);
    if (!ids.length) return;
    ids.forEach((i) => asked.current.add(i));
    fetchFeedExtras(ids).then((x) => setExtras((e) => ({ ...e, ...x })), () => ids.forEach((i) => asked.current.delete(i)));
  }, [key, gen]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Forget what we have (after a reload), so comment previews are fresh. */
  const reset = () => { asked.current.clear(); setGen((g) => g + 1); };
  return { extras, reset };
}

// ---- The post --------------------------------------------------------------------------------------
type Extra = { saved: boolean; previews: CommentPreview[] };

/**
 * A post, laid out the way people know from Instagram: who and when, the photo edge to edge (double-tap
 * to like), then like · comment · share and save, the like count, the caption and the newest comments.
 */
export function PostCard({ a, me, onChange, detail, extra, bleed = true }: { a: Activity; me: string; onChange: () => void; detail?: boolean; extra?: Extra; /** Media edge to edge (inside a padded screen). */ bleed?: boolean }) {
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cheered, setCheered] = useState<string | null>(null);
  const mineAuthor = a.user_id === me;
  const canEdit = mineAuthor && !AUTO.includes(a.kind);

  // Optimistic like and save, reset whenever fresh data for the post arrives.
  const [base, setBase] = useState({ a, extra });
  const [local, setLocal] = useState<{ liked?: boolean; total?: number; saved?: boolean }>({});
  if (base.a !== a || base.extra !== extra) { setBase({ a, extra }); setLocal({}); }
  const serverTotal = Object.values(a.reactions ?? {}).reduce((x, y) => x + y, 0);
  const liked = local.liked ?? !!a.my_reaction;
  const total = local.total ?? serverTotal;
  const saved = local.saved ?? !!extra?.saved;

  const [burst] = useState(() => new Animated.Value(0));
  const like = async (on = !liked) => {
    tap();
    if (on === liked) return;
    setLocal((l) => ({ ...l, liked: on, total: Math.max(0, total + (on ? 1 : -1)) }));
    try { await react(me, a.id, on ? 'heart' : null); } catch { setLocal((l) => ({ ...l, liked: !on, total })); }
  };
  const doubleTap = () => {
    burst.setValue(0);
    Animated.sequence([Animated.spring(burst, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 10 }), Animated.delay(350), Animated.timing(burst, { toValue: 0, duration: 200, useNativeDriver: true })]).start();
    like(true);
  };
  const save = async () => {
    tap();
    const on = !saved;
    setLocal((l) => ({ ...l, saved: on }));
    try { await savePost(a.id, on); } catch (e) { setLocal((l) => ({ ...l, saved: !on })); setErr((e as Error).message); }
  };
  const remove = async () => {
    if (!(await ask({ title: 'Delete this post?', body: 'It will be removed for everyone. This can’t be undone.', confirm: 'Delete', destructive: true }))) return;
    try { await deletePost(a.id); postsChanged(); onChange(); } catch (e) { setErr((e as Error).message); }
  };
  const block = async () => {
    if (!(await ask({ title: `Block ${a.name || 'this person'}?`, body: 'You won’t see each other’s posts or messages. They aren’t told.', confirm: 'Block', destructive: true }))) return;
    try { await blockPlayer(a.user_id); onChange(); } catch (e) { setErr((e as Error).message); }
  };
  const cheer = async (t: string) => {
    tap(); setCheered(t);
    try { await addComment(me, a.id, t); success(); onChange(); } catch (e) { setCheered(null); setErr((e as Error).message); }
  };

  const k = KIND[a.kind] ?? KIND.post;
  const ctx = (a.data?.context ?? null) as PostContext | null;
  const moment = MOMENTS.has(a.kind) && !a.media.length;
  const long = a.body.length > 160 && !detail && !more;
  const who = mineAuthor ? 'You' : a.name || 'Player';
  const open = () => router.push(`/activity/${a.id}` as never);
  const profile = () => router.push(`/player/${a.user_id}` as never);
  const audience = a.visibility === 'private' ? 'Only you' : a.visibility === 'friends' ? 'Friends' : null;

  return (
    <View style={{ gap: 10 }} accessibilityLabel={`Post by ${who}`}>
      {/* Who · when */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <PlayerAvatar name={a.name || 'P'} crest={a.crest} size={36} userId={a.user_id} hideLevel link />
        <Pressable accessibilityRole="link" accessibilityLabel={`${who}'s profile`} onPress={profile} style={{ flex: 1, minWidth: 0 }}>
          <Txt v="bodyMStrong" numberOfLines={1}>{who} <Txt v="bodyS" color={colors.textTertiary}>· {ago(a.created_at)}{a.data?.edited_at ? ' · edited' : ''}</Txt></Txt>
          {(a.kind !== 'post' || audience) && (
            <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{[a.kind !== 'post' ? k.label : null, audience].filter(Boolean).join(' · ')}</Txt>
          )}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Post options" hitSlop={12} onPress={() => setMenu(true)} style={{ padding: 4 }}><Icon name="more" size={20} color={colors.textSecondary} /></Pressable>
      </View>

      {/* Photo / video, or the progress moment */}
      {a.media.length > 0 && (
        <View>
          <MediaStrip media={a.media} onDoubleTap={doubleTap} bleed={bleed} />
          <Animated.View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: '40%', opacity: burst, transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
            <Icon name="heart" size={84} color="#FFFFFF" filled />
          </Animated.View>
        </View>
      )}
      {moment && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderStrong }}>
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: tint(colors.steel, 0.14), borderWidth: 1, borderColor: tint(colors.steel, 0.45), alignItems: 'center', justifyContent: 'center' }}>
            {bigOf(a.kind, a.body) ? <Txt v="hudM">{bigOf(a.kind, a.body)}</Txt> : <Icon name={k.icon} size={22} color={colors.steel} />}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt v="hudS" color={colors.accentLight}>{k.label.toUpperCase()}</Txt>
            <Txt v="headingS" selectable>{a.body}</Txt>
          </View>
        </View>
      )}

      {/* Like · comment · share ··· save */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: a.media.length ? 0 : -2 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={liked ? 'Unlike' : 'Like'} accessibilityState={{ selected: liked }} hitSlop={8} onPress={() => like()}>
          <Icon name="heart" size={25} color={liked ? '#FF5C7A' : colors.textPrimary} filled={liked} strokeWidth={1.8} />
        </Pressable>
        {!detail && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Comment${a.comments ? `, ${a.comments} comments` : ''}`} hitSlop={8} onPress={open}>
            <Icon name="message" size={24} strokeWidth={1.8} />
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Share" hitSlop={8} onPress={() => { tap(); setSharing(true); }}>
          <Icon name="send" size={23} strokeWidth={1.8} />
        </Pressable>
        <View style={{ flex: 1 }} />
        {extra && socialFeatures.saves && (
          <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Remove from saved' : 'Save'} accessibilityState={{ selected: saved }} hitSlop={8} onPress={save}>
            <Icon name="bookmark" size={23} filled={saved} color={colors.textPrimary} strokeWidth={1.8} />
          </Pressable>
        )}
      </View>

      {total > 0 && <Txt v="bodyMStrong">{total.toLocaleString('en-US')} {total === 1 ? 'like' : 'likes'}</Txt>}

      {ctx?.label && <ContextTag c={ctx} />}

      {/* Caption */}
      {!moment && !!a.body && (
        <Txt v="bodyM" selectable>
          <Txt v="bodyMStrong" onPress={profile}>{who} </Txt>
          {long ? `${a.body.slice(0, 150).trimEnd()}… ` : a.body}
          {long && <Txt v="bodyM" color={colors.textTertiary} onPress={() => setMore(true)}>more</Txt>}
        </Txt>
      )}
      {a.shared_from && (
        <Pressable accessibilityRole="link" onPress={() => router.push(`/activity/${a.shared_from}` as never)} style={{ padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderStrong, gap: 4 }}>
          <Txt v="caption" color={colors.textTertiary}>{a.shared_name ?? 'Original post'}</Txt>
          <Txt v="bodyM" numberOfLines={4}>{a.shared_body ?? 'This post is no longer available.'}</Txt>
        </Pressable>
      )}

      {/* Comments preview */}
      {!detail && (
        <View style={{ gap: 4 }}>
          {a.comments > (extra?.previews.length ?? 0) && (
            <Pressable accessibilityRole="link" onPress={open}><Txt v="bodyM" color={colors.textTertiary}>View {a.comments === 2 ? 'both' : `all ${a.comments}`} comments</Txt></Pressable>
          )}
          {extra?.previews.map((c) => (
            <Pressable key={c.id} onPress={open} accessibilityRole="link">
              <Txt v="bodyM" numberOfLines={2}><Txt v="bodyMStrong">{c.user_id === me ? 'You' : c.name} </Txt>{c.body}</Txt>
            </Pressable>
          ))}
          {MOMENTS.has(a.kind) && !mineAuthor ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
              {CHEERS.map((t) => (
                <Pressable key={t} accessibilityRole="button" accessibilityLabel={`Comment “${t}”`} disabled={!!cheered} onPress={() => cheer(t)}
                  style={({ pressed }) => ({ height: 32, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: 'center', borderWidth: 1, borderColor: cheered === t ? colors.steel : colors.borderStrong, backgroundColor: pressed ? colors.bgElevated : 'transparent', opacity: cheered && cheered !== t ? 0.4 : 1 })}>
                  <Txt v="bodyS" color={cheered === t ? colors.steel : colors.textSecondary}>{cheered === t ? 'Sent' : t}</Txt>
                </Pressable>
              ))}
            </View>
          ) : a.comments === 0 ? (
            <Pressable accessibilityRole="button" onPress={open}><Txt v="bodyM" color={colors.textTertiary}>Add a comment…</Txt></Pressable>
          ) : null}
        </View>
      )}
      {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}

      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={[
        ...(extra && socialFeatures.saves ? [{ icon: 'bookmark' as const, label: saved ? 'Remove from saved' : 'Save', onPress: save }] : []),
        ...(!mineAuthor ? [{ icon: 'user' as const, label: `View ${a.name || 'their'} profile`, onPress: profile }] : []),
        ...(canEdit ? [{ icon: 'edit' as const, label: 'Edit caption', onPress: () => setEditing(true) }] : []),
        ...(mineAuthor ? [{ icon: 'trash' as const, label: 'Delete post', danger: true, onPress: remove }]
          : [{ icon: 'flag' as const, label: 'Report post', danger: true, onPress: () => setReporting(true) }, { icon: 'ban' as const, label: `Block ${a.name || 'this person'}`, danger: true, onPress: block }]),
      ]} />
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} onSubmit={(reason) => report('activity', a.id, null, reason) as Promise<void>} />
      <EditTextSheet visible={editing} onClose={() => setEditing(false)} title="Edit caption" initial={a.body} onSave={async (t) => { await editPost(a.id, t); onChange(); }} />
      <ShareSheet visible={sharing} onClose={() => setSharing(false)} a={a} me={me} onReposted={() => { postsChanged(); onChange(); }} />
    </View>
  );
}

/** Share: send the post to a friend (an end-to-end encrypted message), or repost a public post to your followers. */
function ShareSheet({ visible, onClose, a, me, onReposted }: { visible: boolean; onClose: () => void; a: Activity; me: string; onReposted: () => void }) {
  const friends = useLoad(() => (visible ? fetchFriends() : Promise.resolve(null)), [visible]);
  const [sent, setSent] = useState<Record<string, 'busy' | 'sent' | string>>({});
  const [reposted, setReposted] = useState<'idle' | 'busy' | 'done'>('idle');
  const [err, setErr] = useState<string | null>(null);
  const [was, setWas] = useState(visible);
  if (was !== visible) { setWas(visible); if (visible) { setSent({}); setReposted('idle'); setErr(null); } }
  const list = (friends.data ?? []).filter((f) => f.status === 'accepted');
  const snippet = a.body.length > 90 ? `${a.body.slice(0, 90).trimEnd()}…` : a.body;
  const send = async (id: string) => {
    tap(); setSent((s) => ({ ...s, [id]: 'busy' }));
    try {
      await sendTo(me, id, { t: 'text', b: `Shared ${a.user_id === me ? 'my' : `${a.name || 'a'}'s`} post: “${snippet}”`, d: { post: a.id } });
      setSent((s) => ({ ...s, [id]: 'sent' })); success();
    } catch (e) { setSent((s) => ({ ...s, [id]: (e as Error).message })); }
  };
  const repost = async () => {
    setReposted('busy');
    try { await createPost('share', `Sharing ${a.name}'s post`, 'public', [], a.id); setReposted('done'); success(); onReposted(); } catch (e) { setReposted('idle'); setErr((e as Error).message); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Share" maxHeight={0.75}>
      {a.visibility === 'public' && a.user_id !== me && (
        <Pressable accessibilityRole="button" disabled={reposted !== 'idle'} onPress={repost} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}><Icon name="refresh" size={19} /></View>
          <View style={{ flex: 1 }}><Txt v="bodyMStrong">Repost to your followers</Txt><Txt v="bodyS" color={colors.textTertiary}>Shows on your profile and in their feeds</Txt></View>
          {reposted === 'busy' ? <ActivityIndicator color={colors.textTertiary} /> : reposted === 'done' ? <Icon name="check" size={18} color={colors.success} /> : null}
        </Pressable>
      )}
      <Txt v="caption" color={colors.textTertiary}>SEND TO A FRIEND · END-TO-END ENCRYPTED</Txt>
      {friends.loading ? <ActivityIndicator color={colors.textTertiary} /> : list.length === 0 ? (
        <Txt v="bodyS" color={colors.textTertiary}>Add friends to send them posts.</Txt>
      ) : list.map((f) => {
        const st = sent[f.id];
        return (
          <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
            <PlayerAvatar name={f.name} size={44} userId={f.id} hideLevel />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="bodyMStrong" numberOfLines={1}>{f.name}</Txt>
              {st && st !== 'busy' && st !== 'sent' && <Txt v="caption" color={colors.danger} numberOfLines={2}>{st}</Txt>}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Send to ${f.name}`} disabled={st === 'busy' || st === 'sent'} onPress={() => send(f.id)}
              style={{ minWidth: 72, height: 34, paddingHorizontal: 14, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: st === 'sent' ? colors.bgElevated : colors.accent }}>
              {st === 'busy' ? <ActivityIndicator size="small" color={colors.textOnAccent} /> : <Txt v="bodyS" color={st === 'sent' ? colors.textSecondary : colors.textOnAccent} style={{ fontWeight: '700' }}>{st === 'sent' ? 'Sent' : 'Send'}</Txt>}
            </Pressable>
          </View>
        );
      })}
      {err && <Txt v="bodyS" color={colors.danger}>{err}</Txt>}
    </Sheet>
  );
}

/** "What's new?" prompt that opens Create. (Writing happens on its own screen, like Instagram.) */
export function PostComposer({ me, initialKind }: { me: string; onPosted?: () => void; compact?: boolean; initialKind?: PostKind }) {
  const myName = useApp((s) => s.profile.name) || 'You';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Create a post" onPress={() => { tap(); router.push((initialKind ? `/post/new?kind=${initialKind}` : '/post/new') as never); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.8 : 1 })}>
      <PlayerAvatar name={myName} size={36} userId={me} hideLevel />
      <View style={{ flex: 1, minWidth: 0, height: 40, borderRadius: radius.pill, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle }}>
        <Txt v="bodyM" color={colors.textTertiary} numberOfLines={1}>Share a win or ask for advice…</Txt>
      </View>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgElevated }}><Icon name="image" size={18} color={colors.textSecondary} /></View>
    </Pressable>
  );
}

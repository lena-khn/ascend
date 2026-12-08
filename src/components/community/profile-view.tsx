import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ActionSheet, ReportSheet } from '@/components/chat-ui';
import { PostGrid } from '@/components/community/discover';
import { Icon, type IconName } from '@/components/icon';
import { ask } from '@/components/sheet';
import { Loading, PlayerAvatar } from '@/components/social';
import { success, tap, Txt } from '@/components/ui';
import { pathById, type PathId } from '@/data/paths';
import { startDirect } from '@/lib/chat';
import {
  addFriend, ago, blockPlayer, fetchBadges, fetchPlayer, fetchProfileStats, fetchSaved, fetchUserPosts, follow, inviteToGuild, isOnline, leagueById,
  onPostsChanged, removeFriend, socialFeatures, report, respondFriend, setPartner, useLoad,
} from '@/lib/social';
import { colors, gutter, radius } from '@/theme';

type Tab = 'posts' | 'progress' | 'saved';

/**
 * A profile laid out like Instagram's: picture and counts, name and bio, one row of actions, then a
 * grid of posts. ASCEND adds the character identity (level, rank, streak) and a Progress tab with
 * shared achievements, skill paths and challenge badges. Only what the person chose to share is shown.
 */
export function ProfileView({ id, me }: { id: string; me: string }) {
  const self = id === me;
  const p = useLoad(() => fetchPlayer(id), [id]);
  const stats = useLoad(() => fetchProfileStats(id), [id]);
  const posts = useLoad(() => fetchUserPosts(id), [id]);
  const badges = useLoad(() => fetchBadges(id).catch(() => []), [id]);
  const [tab, setTab] = useState<Tab>('posts');
  const saved = useLoad(() => (self && tab === 'saved' ? fetchSaved() : Promise.resolve(null)), [self, tab]);
  const [note, setNote] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const reload = () => { p.reload(); stats.reload(); posts.reload(); };
  useEffect(() => onPostsChanged(() => { posts.reload(); stats.reload(); }), [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const mounted = useRef(false);
  useFocusEffect(useCallback(() => { if (!mounted.current) { mounted.current = true; return; } posts.reload(); stats.reload(); if (self && tab === 'saved') saved.reload(); }, [self, tab])); // eslint-disable-line react-hooks/exhaustive-deps

  if (p.loading) return <Loading />;
  if (p.error) return <Loading error={p.error} />;
  const d = p.data;
  if (!d) {
    return (
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 40 }}>
        <Icon name="lock" size={28} color={colors.textTertiary} />
        <Txt v="headingM">This profile is private</Txt>
        <Txt v="bodyS" color={colors.textTertiary} center>Only their friends can see it.</Txt>
      </View>
    );
  }

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) { setNote(ok); success(); } reload(); } catch (e) { setNote(friendly((e as Error).message, d.name)); }
    setBusy(false);
  };
  const message = async () => { tap(); try { router.push(`/dm/${await startDirect(d.id)}` as never); } catch (e) { setNote(friendly((e as Error).message, d.name)); } };
  const online = isOnline(d.last_active);
  const level = d.crest.level;
  const identity = [...new Set([d.crest.rankName, d.crest.title].filter(Boolean))].join(' · ');
  const streak = d.crest.streak ?? 0;
  const counts: [string, number | null | undefined, (() => void)?][] = [
    ['posts', stats.data?.posts ?? posts.data?.length],
    ['followers', stats.data?.followers],
    ['following', stats.data?.following],
    ['friends', stats.data?.friends, self ? () => router.push('/community?s=discover&v=friends' as never) : undefined],
  ];

  // Follow is the main action (like Instagram); friends and messages sit next to it.
  const friendBtn: { label: string; icon: IconName; on: () => void } | null = self ? null
    : d.friend_status === 'friends' ? null
    : d.friend_status === 'received' ? { label: 'Accept', icon: 'check', on: () => run(() => respondFriend(d.id, true), 'You’re friends now.') }
    : d.friend_status === 'sent' ? { label: 'Requested', icon: 'clock', on: () => run(() => removeFriend(d.id), 'Request cancelled.') }
    : { label: 'Add friend', icon: 'plus', on: () => run(() => addFriend(d.id), 'Friend request sent.') };

  return (
    <>
      {/* Picture + counts */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable disabled={!self} accessibilityRole={self ? 'button' : undefined} accessibilityLabel={self ? 'Change profile picture' : undefined} onPress={() => router.push('/profile-photo' as never)}>
          <PlayerAvatar name={d.name || 'P'} crest={d.crest} size={80} active={d.last_active} userId={d.id} hideLevel />
          {self && <View style={s.editPic}><Icon name="plus" size={12} color={colors.textOnAccent} strokeWidth={3} /></View>}
        </Pressable>
        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row' }}>
          {counts.map(([k, v, on]) => (
            <Pressable key={k} disabled={!on} onPress={on} accessibilityRole={on ? 'button' : undefined} accessibilityLabel={`${v ?? 0} ${k}`} style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
              <Txt v="hudM" numberOfLines={1}>{v == null ? '–' : v >= 10000 ? `${(v / 1000).toFixed(v >= 100000 ? 0 : 1)}k` : v.toLocaleString('en-US')}</Txt>
              <Txt v="caption" color={colors.textSecondary} numberOfLines={1}>{k}</Txt>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Name, character identity, bio */}
      <View style={{ gap: 3, marginTop: -4 }}>
        <Txt v="headingM" numberOfLines={1}>{d.name || 'Player'}</Txt>
        <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>
          {[d.username ? `@${d.username}` : null, online ? 'Active now' : d.last_active ? `Active ${ago(d.last_active)} ago` : null].filter(Boolean).join(' · ')}
        </Txt>
        {(level || identity || streak > 0) && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
            {!!level && <Tag icon="bolt" text={`Level ${level}`} />}
            {!!identity && <Tag icon="shield" text={identity} />}
            {streak > 0 && <Tag icon="flame" text={`${streak}-day streak`} />}
            <Tag icon="trophy" text={`${leagueById(d.league).name} league`} />
          </View>
        )}
        {!!d.bio && <Txt v="bodyM" style={{ marginTop: 6 }}>{d.bio}</Txt>}
      </View>

      {/* Actions */}
      {self ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label="Edit profile" onPress={() => router.push('/public-profile' as never)} />
          <Btn label="Picture" onPress={() => router.push('/profile-photo' as never)} />
          <Btn label="New post" onPress={() => router.push('/post/new' as never)} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label={d.following ? 'Following' : 'Follow'} primary={!d.following} disabled={busy}
            onPress={() => run(() => follow(me, d.id, !d.following))} />
          <Btn label="Message" onPress={message} />
          {friendBtn && <Btn label={friendBtn.label} onPress={friendBtn.on} disabled={busy} />}
          <Btn icon="more" label="More options" onPress={() => setMenu(true)} square />
        </View>
      )}
      {note && <Txt v="bodyS" color={colors.textSecondary} center>{note}</Txt>}

      {/* Tabs: posts grid · progress · saved (you only) */}
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong, marginHorizontal: -gutter }}>
        {([['posts', 'grid', 'Posts'], ['progress', 'star', 'Progress'], ...(self && socialFeatures.saves ? [['saved', 'bookmark', 'Saved']] : [])] as [Tab, IconName, string][]).map(([t, icon, label]) => {
          const on = tab === t;
          return (
            <Pressable key={t} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => { tap(); setTab(t); }}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1.5, borderColor: on ? colors.textPrimary : 'transparent', marginBottom: -StyleSheet.hairlineWidth }}>
              <Icon name={icon} size={22} color={on ? colors.textPrimary : colors.textTertiary} strokeWidth={on ? 2 : 1.7} />
            </Pressable>
          );
        })}
      </View>

      {tab === 'posts' && (posts.loading ? <ActivityIndicator color={colors.textTertiary} style={{ paddingVertical: 24 }} />
        : posts.data === null ? <Txt v="bodyS" color={colors.textTertiary} center>Posts appear here after the next server update.</Txt>
        : (posts.data ?? []).length === 0 ? (
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 28 }}>
            <View style={s.emptyIcon}><Icon name="image" size={26} color={colors.textSecondary} /></View>
            <Txt v="headingM">{self ? 'Share your first post' : 'No posts yet'}</Txt>
            <Txt v="bodyS" color={colors.textTertiary} center>{self ? 'Progress, a workout, a question — your posts show up here.' : `When ${d.name || 'they'} shares something you can see, it’s here.`}</Txt>
            {self && <Pressable accessibilityRole="button" onPress={() => router.push('/post/new' as never)} style={{ marginTop: 4 }}><Txt v="bodyMStrong" color={colors.accentLight}>Create a post</Txt></Pressable>}
          </View>
        ) : <PostGrid posts={posts.data!} names={false} />)}

      {tab === 'progress' && (
        <View style={{ gap: 18 }}>
          {d.crest.challenge && (
            <View style={{ gap: 8 }}>
              <Txt v="caption" color={colors.textTertiary}>CURRENT CHALLENGE</Txt>
              <Row_ icon="flag" title={d.crest.challenge} />
            </View>
          )}
          {(badges.data ?? []).length > 0 && (
            <View style={{ gap: 8 }}>
              <Txt v="caption" color={colors.textTertiary}>CHALLENGE BADGES</Txt>
              {badges.data!.map((b) => <Row_ key={b.event_id} icon="crown" title={b.title} sub={b.reward || `Earned ${ago(b.awarded_at)} ago`} onPress={() => router.push(`/event/${b.event_id}` as never)} />)}
            </View>
          )}
          {(d.crest.paths?.length ?? 0) > 0 && (
            <View style={{ gap: 8 }}>
              <Txt v="caption" color={colors.textTertiary}>SKILL PATHS</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {d.crest.paths!.map((x) => <Tag key={x.id} icon={pathById(x.id as PathId)?.icon ?? 'star'} text={`${pathById(x.id as PathId)?.name ?? x.id} · Lv ${x.level}`} />)}
              </View>
            </View>
          )}
          {d.crest.achievements ? <Row_ icon="star" title={`${d.crest.achievements} achievements unlocked`} onPress={self ? () => router.push('/achievements' as never) : undefined} /> : null}
          {!d.crest.challenge && !(badges.data ?? []).length && !(d.crest.paths?.length) && !d.crest.achievements && (
            <Txt v="bodyS" color={colors.textTertiary} center style={{ paddingVertical: 20 }}>{self ? 'Turn on “Share stats” in Privacy to show your level, paths and achievements here.' : 'Nothing shared yet.'}</Txt>
          )}
          {self && <Txt v="caption" color={colors.textTertiary} center>You choose what’s shown here in Privacy. Habits and quit counters are never shown.</Txt>}
        </View>
      )}

      {tab === 'saved' && (saved.loading ? <ActivityIndicator color={colors.textTertiary} style={{ paddingVertical: 24 }} />
        : (saved.data ?? []).length === 0 ? (
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 28 }}>
            <View style={s.emptyIcon}><Icon name="bookmark" size={24} color={colors.textSecondary} /></View>
            <Txt v="headingM">Save posts for later</Txt>
            <Txt v="bodyS" color={colors.textTertiary} center>Tap the bookmark on any post. Only you can see what you saved.</Txt>
          </View>
        ) : <PostGrid posts={saved.data!} />)}

      {!self && (
        <>
          <ActionSheet visible={menu} onClose={() => setMenu(false)} title={d.name} actions={[
            ...(d.is_friend ? [{ icon: 'shield' as const, label: d.partner ? 'Stop being accountability partners' : 'Become accountability partners', onPress: () => run(() => setPartner(d.id, !d.partner), d.partner ? 'Partnership ended.' : 'You’re accountability partners now.') }] : []),
            { icon: 'users' as const, label: 'Invite to my guild', onPress: () => run(() => inviteToGuild(d.id), 'Guild invite sent.') },
            ...(d.is_friend ? [{ icon: 'x' as const, label: 'Remove friend', onPress: async () => { if (await ask({ title: `Remove ${d.name}?`, body: 'You can add each other again later.', confirm: 'Remove', destructive: true })) run(() => removeFriend(d.id), 'Removed.'); } }] : []),
            { icon: 'flag' as const, label: 'Report', danger: true, onPress: () => setReporting(true) },
            { icon: 'ban' as const, label: 'Block', danger: true, onPress: async () => { if (await ask({ title: `Block ${d.name}?`, body: 'They won’t be able to find you, message you or see your posts. They aren’t told.', confirm: 'Block', destructive: true })) { await run(() => blockPlayer(d.id)); router.back(); } } },
          ]} />
          <ReportSheet visible={reporting} onClose={() => setReporting(false)} onSubmit={(reason) => report('user', null, d.id, reason) as Promise<void>} />
        </>
      )}
    </>
  );
}

const friendly = (m: string, name: string) => /only accepts messages from friends/i.test(m)
  ? `${name || 'They'} only accept messages from friends. Send a friend request first.`
  : /not accept|nobody/i.test(m) ? `${name || 'They'} aren’t accepting messages right now.` : m;

function Btn({ label, onPress, primary, disabled, icon, square }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean; icon?: IconName; square?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flex: square ? undefined : 1, width: square ? 40 : undefined, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
        backgroundColor: primary ? (pressed ? '#D9DEE8' : colors.accent) : pressed ? colors.bgRaised : colors.bgElevated, opacity: disabled ? 0.6 : 1 })}>
      {icon ? <Icon name={icon} size={17} color={colors.textPrimary} /> : <Txt v="bodyMStrong" color={primary ? colors.textOnAccent : colors.textPrimary} numberOfLines={1}>{label}</Txt>}
    </Pressable>
  );
}

function Tag({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 26, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle }}>
      <Icon name={icon} size={12} color={colors.steel} /><Txt v="bodyS" color={colors.textSecondary} numberOfLines={1}>{text}</Txt>
    </View>
  );
}

function Row_({ icon, title, sub, onPress }: { icon: IconName; title: string; sub?: string; onPress?: () => void }) {
  return (
    <Pressable disabled={!onPress} accessibilityRole={onPress ? 'link' : undefined} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={18} color={colors.steel} /></View>
      <View style={{ flex: 1, minWidth: 0 }}><Txt v="bodyMStrong" numberOfLines={2}>{title}</Txt>{sub ? <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{sub}</Txt> : null}</View>
      {onPress && <Icon name="chevR" size={16} color={colors.textTertiary} />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  editPic: { position: 'absolute', right: 0, bottom: 2, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.bgBase, alignItems: 'center', justifyContent: 'center' },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
});

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { SharedStreak } from '@/components/challenges';
import { EmptyPanel } from '@/components/community/empty';
import { PostCard, PostComposer } from '@/components/feed';
import { Icon, type IconName } from '@/components/icon';
import { Loading, PlayerAvatar, Segmented } from '@/components/social';
import { Card, tap, Txt } from '@/components/ui';
import * as ch from '@/lib/challenges';
import * as chat from '@/lib/chat';
import { fetchFeed, fetchFriends, fetchOnlineFriends, liveFeed, myServers, useLoad, type Activity, type FeedFilter } from '@/lib/social';
import { colors, radius } from '@/theme';

const FILTERS: { id: FeedFilter; label: string }[] = [
  { id: 'all', label: 'For you' }, { id: 'friends', label: 'Friends' }, { id: 'following', label: 'Following' }, { id: 'discover', label: 'Popular' },
];
const EMPTY_TITLE: Partial<Record<FeedFilter, string>> = { all: 'Your feed is quiet', friends: 'No posts from friends yet', following: 'Not following anyone yet', discover: 'Nothing popular right now' };
const EMPTY_ICON: Partial<Record<FeedFilter, IconName>> = { all: 'sparkles', friends: 'users', following: 'eye', discover: 'flame' };
const EMPTY: Record<string, string> = {
  all: 'Add friends or follow people and their progress shows up here — or share the first update.',
  friends: 'Your friends haven’t posted yet. Be the first to share a win.',
  following: 'Follow people from their profile to see their public posts here.',
  discover: 'No public posts in the last two weeks yet.',
};
const PAGE = 15;

/** Community → Home: what you're doing together, then the live activity feed. */
export function CommunityHome({ me, goTo }: { me: string; goTo: (s: 'discover' | 'challenges') => void }) {
  const friends = useLoad(fetchFriends, [me]);
  const online = useLoad(fetchOnlineFriends, [me]);
  const joined = useLoad(() => myServers(me), [me]);
  useFocusEffect(useCallback(() => { online.reload(); }, [])); // eslint-disable-line react-hooks/exhaustive-deps
  const accepted = (friends.data ?? []).filter((f) => f.status === 'accepted');
  const newcomer = !friends.loading && !joined.loading && accepted.length === 0 && (joined.data ?? []).length === 0;

  return (
    <>
      {newcomer && (
        <Card accent={colors.accent} style={{ gap: 8 }}>
          <Txt v="headingS">Welcome — three easy first steps</Txt>
          {[
            { icon: 'users' as IconName, t: 'Find friends or an accountability partner', on: () => goTo('discover') },
            { icon: 'flag' as IconName, t: 'Join a challenge', on: () => goTo('challenges') },
            { icon: 'sun' as IconName, t: 'Say hi in the Beginner group', on: () => router.push('/server/beginners' as never) },
          ].map((x) => (
            <Pressable key={x.t} accessibilityRole="button" onPress={() => { tap(); x.on(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Icon name={x.icon} size={16} color={colors.accentLight} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{x.t}</Txt><Icon name="chevR" size={14} color={colors.textTertiary} />
            </Pressable>
          ))}
        </Card>
      )}

      <MyChallenges />

      {(online.data ?? []).length > 0 && (
        <View style={{ gap: 8 }}>
          <Txt v="caption" color={colors.textTertiary}>FRIENDS ONLINE</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
            {online.data!.map((f) => (
              <Pressable key={f.id} accessibilityLabel={`Message ${f.name}`} onPress={async () => { try { router.push(`/dm/${await chat.startDirect(f.id)}` as never); } catch { router.push(`/player/${f.id}` as never); } }} style={{ alignItems: 'center', gap: 6, width: 60 }}>
                <PlayerAvatar name={f.name} crest={f.crest} size={48} active={f.last_active} userId={f.id} hideLevel />
                <Txt v="caption" numberOfLines={1}>{f.name}</Txt>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      <LiveFeed me={me} goToDiscover={() => goTo('discover')} />
    </>
  );
}

/** Your active challenges with their shared streaks (at most two, the rest are in Challenges). */
function MyChallenges() {
  const mine = useLoad(async () => {
    const active = (await ch.history()).filter((x) => x.state === 'active').slice(0, 2);
    return Promise.all(active.map(async (h) => ({ h, info: await ch.info(h.id).catch(() => null), g: await ch.group(h.id).catch(() => null) })));
  }, []);
  useFocusEffect(useCallback(() => { mine.reload(); }, [])); // eslint-disable-line react-hooks/exhaustive-deps
  if (!(mine.data ?? []).length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Txt v="caption" color={colors.textTertiary}>YOUR CHALLENGES TODAY</Txt>
      {mine.data!.map(({ h, info, g }) => (
        <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={h.title} onPress={() => router.push(`/event/${h.id}` as never)}>
          {g && info && info.track !== 'xp' && g.members > 1 ? <SharedStreak g={g} title={h.title} rule={ch.ruleText(info)} /> : (
            <Card style={{ gap: 4 }}><Txt v="headingS">{h.title}</Txt><Txt v="caption" color={colors.textTertiary}>{h.done} of {h.required} days · streak {h.streak}</Txt></Card>
          )}
        </Pressable>
      ))}
    </View>
  );
}

/** The activity feed with filters, paging, and new posts arriving live (shown behind a pill so the list never jumps). */
function LiveFeed({ me, goToDiscover }: { me: string; goToDiscover: () => void }) {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [rows, setRows] = useState<Activity[]>([]);
  const [state, setState] = useState<'loading' | 'idle' | 'more' | 'end' | { error: string }>('loading');
  const [incoming, setIncoming] = useState<number[]>([]);
  const [compose, setCompose] = useState(0); // >0 opens the composer (from the empty state)
  const gen = useRef(0);

  const load = useCallback(async (reset: boolean, f: FeedFilter, before: string | null) => {
    const g = ++gen.current;
    try {
      const page = (await fetchFeed(f, reset ? null : before, PAGE)) ?? [];
      if (g !== gen.current) return; // a newer load replaced this one
      setRows((r) => (reset ? page : [...r, ...page.filter((p) => !r.some((x) => x.id === p.id))]));
      setState(page.length < PAGE || f === 'discover' ? 'end' : 'idle');
      if (reset) setIncoming([]);
    } catch (e) { if (g === gen.current) setState({ error: (e as Error).message }); }
  }, []);
  useEffect(() => {
    const g = ++gen.current;
    fetchFeed(filter, null, PAGE).then(
      (res) => { const page = res ?? []; if (g === gen.current) { setRows(page); setState(page.length < PAGE || filter === 'discover' ? 'end' : 'idle'); setIncoming([]); } },
      (e: Error) => { if (g === gen.current) setState({ error: e.message }); });
  }, [filter]);

  // Live: your own posts appear at once; others' wait behind "N new posts" (duplicates ignored).
  useEffect(() => liveFeed(me, (id, author) => {
    if (author === me) { load(true, filter, null); return; }
    setIncoming((l) => (l.includes(id) ? l : [...l, id]));
  }), [me, filter, load]);
  const fresh = incoming.filter((id) => !rows.some((r) => r.id === id));

  return (
    <View style={{ gap: 12 }}>
      <PostComposer key={compose} me={me} compact={!compose} initialKind={compose ? 'progress' : undefined} onPosted={() => { setCompose(0); load(true, filter, null); }} />
      <Segmented items={FILTERS} value={filter} onChange={(f) => { if (f !== filter) { setState('loading'); setFilter(f); } }} />
      {fresh.length > 0 && filter !== 'discover' && (
        <Pressable accessibilityRole="button" onPress={() => { tap(); load(true, filter, null); }} style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: colors.accent }}>
          <Icon name="refresh" size={14} color={colors.textOnAccent} /><Txt v="bodyS" color={colors.textOnAccent}>{fresh.length} new post{fresh.length === 1 ? '' : 's'}</Txt>
        </Pressable>
      )}
      {state === 'loading' ? <Loading /> : typeof state === 'object' ? (
        <Card style={{ gap: 8, alignItems: 'center' }}>
          <Txt v="bodyS" color={colors.danger} center>Couldn’t load the feed: {state.error}</Txt>
          <Pressable accessibilityRole="button" onPress={() => { setState('loading'); load(true, filter, null); }}><Txt v="bodyMStrong" color={colors.accentLight}>Try again</Txt></Pressable>
        </Card>
      ) : rows.length === 0 ? (
        <EmptyPanel icon={EMPTY_ICON[filter] ?? 'sparkles'} title={EMPTY_TITLE[filter] ?? 'Nothing here yet'} body={EMPTY[filter]}
          secondary={{ label: 'Find people', icon: 'users', onPress: goToDiscover }} primary={{ label: 'Post', icon: 'edit', onPress: () => setCompose((n) => n + 1) }} />
      ) : (
        <>
          {rows.map((a) => <PostCard key={a.id} a={a} me={me} onChange={() => load(true, filter, null)} />)}
          {state === 'more' ? <ActivityIndicator color={colors.textTertiary} /> : state === 'idle' ? (
            <Pressable accessibilityRole="button" onPress={() => { setState('more'); load(false, filter, rows.at(-1)?.created_at ?? null); }} style={{ alignSelf: 'center', paddingHorizontal: 16, height: 38, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderSubtle }}>
              <Txt v="bodyS" color={colors.textSecondary}>Show more</Txt>
            </Pressable>
          ) : <Txt v="caption" color={colors.textTertiary} center>You’re all caught up.</Txt>}
        </>
      )}
    </View>
  );
}

import { router, useFocusEffect } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { EmptyPanel } from '@/components/community/empty';
import { Suggestions } from '@/components/community/suggestions';
import { PostCard, useFeedExtras } from '@/components/feed';
import { Icon } from '@/components/icon';
import { PlayerAvatar } from '@/components/social';
import { tap, Txt } from '@/components/ui';
import { useAuth } from '@/lib/session';
import { fetchFeed, fetchFriends, isOnline, liveFeed, myServers, onPostsChanged, useLoad, type Activity, type FeedFilter } from '@/lib/social';
import { colors, radius } from '@/theme';

const FILTERS: { id: FeedFilter; label: string }[] = [{ id: 'all', label: 'For you' }, { id: 'following', label: 'Following' }, { id: 'friends', label: 'Friends' }];
const EMPTY: Record<string, { title: string; body: string }> = {
  all: { title: 'Your feed starts here', body: 'Follow people or add friends and their wins show up here. Or be the first — share what you’re working on.' },
  friends: { title: 'No posts from friends yet', body: 'When your friends share progress, it shows up here.' },
  following: { title: 'You’re not following anyone yet', body: 'Follow people from their profile to see their public posts here.' },
};
const PAGE = 15;

/**
 * Community → Home, like Instagram's: your friends at the top (newest posters first, tap to visit),
 * then the feed. Suggested people and groups sit inside the feed instead of above it.
 */
export function CommunityHome({ me, goTo }: { me: string; goTo: (s: 'discover') => void }) {
  const friends = useLoad(fetchFriends, [me]);
  const joined = useLoad(() => myServers(me), [me]);
  useFocusEffect(useCallback(() => { friends.reload(); }, [])); // eslint-disable-line react-hooks/exhaustive-deps
  const accepted = (friends.data ?? []).filter((f) => f.status === 'accepted');
  const [posters, setPosters] = useState<Record<string, string>>({}); // friend id → newest post time (from the feed)

  return (
    <>
      <FriendsRow me={me} friends={accepted} posters={posters} loading={friends.loading} onFind={() => goTo('discover')} />
      <LiveFeed me={me} onRows={(rows) => setPosters(Object.fromEntries(rows.filter((r) => r.user_id !== me).map((r) => [r.user_id, r.created_at])))}
        goToDiscover={() => goTo('discover')}
        suggestions={!friends.loading && !joined.loading ? <Suggestions me={me} friends={friends.data ?? []} joined={joined.data ?? []} onSeeAll={() => goTo('discover')} /> : null} />
    </>
  );
}

/** "Stories" row: you (tap to post), then friends — who posted recently first, ringed; then who's online. */
function FriendsRow({ me, friends, posters, loading, onFind }: { me: string; friends: { id: string; name: string; last_active: string | null }[]; posters: Record<string, string>; loading: boolean; onFind: () => void }) {
  const auth = useAuth();
  const [dayAgo] = useState(() => Date.now() - 86_400_000);
  const fresh = (id: string) => !!posters[id] && new Date(posters[id]).getTime() > dayAgo;
  const sorted = [...friends].sort((a, b) => Number(fresh(b.id)) - Number(fresh(a.id)) || (posters[b.id] ?? '').localeCompare(posters[a.id] ?? '')
    || Number(isOnline(b.last_active)) - Number(isOnline(a.last_active)) || (b.last_active ?? '').localeCompare(a.last_active ?? ''));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingRight: 8 }} style={{ flexGrow: 0, marginTop: 2 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Create a post" onPress={() => { tap(); router.push('/post/new' as never); }} style={s.story}>
        <View>
          <View style={[s.ring, { borderColor: 'transparent' }]}><PlayerAvatar name={auth.profile?.name || 'You'} size={58} userId={me} hideLevel /></View>
          <View style={s.plus}><Icon name="plus" size={13} color={colors.textOnAccent} strokeWidth={3} /></View>
        </View>
        <Txt v="caption" numberOfLines={1} color={colors.textSecondary}>Your post</Txt>
      </Pressable>
      {sorted.slice(0, 24).map((f) => (
        <Pressable key={f.id} accessibilityRole="link" accessibilityLabel={`${f.name}${fresh(f.id) ? ', posted recently' : ''}${isOnline(f.last_active) ? ', online' : ''}`}
          onPress={() => { tap(); router.push(`/player/${f.id}` as never); }} style={s.story}>
          <View style={[s.ring, { borderColor: fresh(f.id) ? colors.steel : colors.borderStrong }]}>
            <PlayerAvatar name={f.name} size={58} userId={f.id} active={f.last_active} hideLevel />
          </View>
          <Txt v="caption" numberOfLines={1} color={fresh(f.id) ? colors.textPrimary : colors.textSecondary}>{f.name.split(' ')[0] || 'Friend'}</Txt>
        </Pressable>
      ))}
      {!loading && friends.length < 4 && (
        <Pressable accessibilityRole="button" accessibilityLabel="Find friends" onPress={() => { tap(); onFind(); }} style={s.story}>
          <View style={[s.ring, { borderColor: colors.borderStrong, borderStyle: 'dashed' }]}>
            <View style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSurface }}><Icon name="users" size={22} color={colors.textSecondary} /></View>
          </View>
          <Txt v="caption" numberOfLines={1} color={colors.textSecondary}>Find friends</Txt>
        </Pressable>
      )}
    </ScrollView>
  );
}

/** The feed with filters, paging and live posts (new ones wait behind a pill so the list never jumps). */
function LiveFeed({ me, goToDiscover, suggestions, onRows }: { me: string; goToDiscover: () => void; suggestions: React.ReactNode; onRows: (rows: Activity[]) => void }) {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [rows, setRows] = useState<Activity[]>([]);
  const [state, setState] = useState<'loading' | 'idle' | 'more' | 'end' | { error: string }>('loading');
  const [incoming, setIncoming] = useState<number[]>([]);
  const gen = useRef(0);
  const { extras, reset } = useFeedExtras(rows);

  const load = useCallback(async (reset_: boolean, f: FeedFilter, before: string | null) => {
    const g = ++gen.current;
    try {
      const page = (await fetchFeed(f, reset_ ? null : before, PAGE)) ?? [];
      if (g !== gen.current) return; // a newer load replaced this one
      setRows((r) => (reset_ ? page : [...r, ...page.filter((p) => !r.some((x) => x.id === p.id))]));
      setState(page.length < PAGE ? 'end' : 'idle');
      if (reset_) setIncoming([]);
    } catch (e) { if (g === gen.current) setState({ error: (e as Error).message }); }
  }, []);
  const refresh = useCallback(() => { reset(); load(true, filter, null); }, [filter, load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const g = ++gen.current;
    fetchFeed(filter, null, PAGE).then(
      (res) => { const page = res ?? []; if (g === gen.current) { setRows(page); setState(page.length < PAGE ? 'end' : 'idle'); setIncoming([]); } },
      (e: Error) => { if (g === gen.current) setState({ error: e.message }); });
  }, [filter]);
  useEffect(() => { if (filter === 'all') onRows(rows); }, [rows, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onPostsChanged(refresh), [refresh]);
  // Coming back from a post (new comment, like) shows fresh counts.
  const first = useRef(true);
  useFocusEffect(useCallback(() => { if (first.current) { first.current = false; return; } refresh(); }, [refresh]));

  // Live: your own posts appear at once; others' wait behind "New posts".
  useEffect(() => liveFeed(me, (id, author) => {
    if (author === me) { load(true, filter, null); return; }
    setIncoming((l) => (l.includes(id) ? l : [...l, id]));
  }), [me, filter, load]);
  const fresh = incoming.filter((id) => !rows.some((r) => r.id === id));

  return (
    <View style={{ gap: 14 }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 22, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong }}>
        {FILTERS.map((f) => {
          const on = f.id === filter;
          return (
            <Pressable key={f.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { tap(); if (!on) { setState('loading'); setFilter(f.id); } }}
              style={{ paddingVertical: 10, borderBottomWidth: 2, borderColor: on ? colors.textPrimary : 'transparent', marginBottom: -StyleSheet.hairlineWidth }}>
              <Txt v="bodyMStrong" color={on ? colors.textPrimary : colors.textTertiary}>{f.label}</Txt>
            </Pressable>
          );
        })}
      </View>
      {fresh.length > 0 && (
        <Pressable accessibilityRole="button" onPress={() => { tap(); load(true, filter, null); }} style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: colors.accent }}>
          <Icon name="refresh" size={14} color={colors.textOnAccent} /><Txt v="bodyS" color={colors.textOnAccent}>{fresh.length} new post{fresh.length === 1 ? '' : 's'}</Txt>
        </Pressable>
      )}
      {state === 'loading' ? <FeedSkeleton /> : typeof state === 'object' ? (
        <View style={{ gap: 8, alignItems: 'center', paddingVertical: 24 }}>
          <Txt v="bodyS" color={colors.textSecondary} center>Couldn’t load the feed. {state.error}</Txt>
          <Pressable accessibilityRole="button" onPress={() => { setState('loading'); load(true, filter, null); }} style={{ padding: 8 }}><Txt v="bodyMStrong" color={colors.accentLight}>Try again</Txt></Pressable>
        </View>
      ) : rows.length === 0 ? (
        <>
          <EmptyPanel icon="sparkles" title={EMPTY[filter]?.title ?? 'Nothing here yet'} body={EMPTY[filter]?.body ?? ''}
            secondary={{ label: 'Find people', icon: 'users', onPress: goToDiscover }} primary={{ label: 'Create a post', icon: 'plus', onPress: () => router.push('/post/new' as never) }} />
          {suggestions}
        </>
      ) : (
        <>
          {rows.map((a, i) => (
            <Fragment key={a.id}>
              <PostCard a={a} me={me} extra={extras[a.id] ?? { saved: false, previews: [] }} onChange={refresh} />
              {i === Math.min(2, rows.length - 1) && suggestions}
              {i < rows.length - 1 && <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.borderSubtle, marginVertical: 4 }} />}
            </Fragment>
          ))}
          {state === 'more' ? <ActivityIndicator color={colors.textTertiary} /> : state === 'idle' ? (
            <Pressable accessibilityRole="button" onPress={() => { setState('more'); load(false, filter, rows.at(-1)?.created_at ?? null); }} style={{ alignSelf: 'center', paddingHorizontal: 18, height: 40, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong }}>
              <Txt v="bodyS" color={colors.textSecondary}>Show more</Txt>
            </Pressable>
          ) : (
            <View style={{ alignItems: 'center', gap: 6, paddingVertical: 12 }}>
              <Icon name="check" size={22} color={colors.steel} />
              <Txt v="bodyMStrong">You’re all caught up</Txt>
              <Pressable accessibilityRole="button" onPress={goToDiscover}><Txt v="bodyS" color={colors.accentLight}>Discover more posts</Txt></Pressable>
            </View>
          )}
        </>
      )}
    </View>
  );
}

/** Quiet placeholder shaped like a post while the feed loads (no spinner jump). */
function FeedSkeleton() {
  return (
    <View style={{ gap: 12 }} accessibilityLabel="Loading posts">
      {[0, 1].map((i) => (
        <View key={i} style={{ gap: 10, opacity: 0.6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bgElevated }} />
            <View style={{ width: 140, height: 12, borderRadius: 6, backgroundColor: colors.bgElevated }} />
          </View>
          <View style={{ height: 240, borderRadius: radius.lg, backgroundColor: colors.bgSurface }} />
          <View style={{ width: '70%', height: 12, borderRadius: 6, backgroundColor: colors.bgElevated }} />
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  story: { width: 70, alignItems: 'center', gap: 6 },
  ring: { width: 66, height: 66, borderRadius: 33, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  plus: { position: 'absolute', right: 2, bottom: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.bgBase, alignItems: 'center', justifyContent: 'center' },
});

import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PostCard, PostComposer } from '@/components/feed';
import { Loading, Segmented, SignedIn } from '@/components/social';
import { TopBar, Txt } from '@/components/ui';
import { fetchFeed, type Activity, type FeedFilter } from '@/lib/social';
import { colors, gutter } from '@/theme';

const FILTERS = [{ id: 'all', label: 'For you' }, { id: 'following', label: 'Following' }, { id: 'friends', label: 'Friends' }, { id: 'groups', label: 'Guild' }, { id: 'discover', label: 'Discover' }] as const;
const EMPTY: Record<string, string> = {
  all: 'Nothing yet. Follow people or add friends, and their progress shows up here.',
  following: 'Follow players from their profile to see their public posts here.',
  friends: 'Your friends haven’t posted yet. Be the first to share a win.',
  groups: 'Join a guild to see what your teammates are working on.',
  discover: 'No public posts in the last two weeks yet.',
};

/** The community feed: progress, questions, wins — with filters, paging and pull to refresh. */
export default function Feed() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: gutter }}><TopBar title="Community feed" /></View>
      <SignedIn>{(me) => <List me={me} />}</SignedIn>
    </View>
  );
}

function List({ me }: { me: string }) {
  const [filter, setFilter] = useState<FeedFilter>('all');
  return <FeedList key={filter} me={me} filter={filter} setFilter={setFilter} />;
}

function FeedList({ me, filter, setFilter }: { me: string; filter: FeedFilter; setFilter: (f: FeedFilter) => void }) {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Activity[]>([]);
  const [state, setState] = useState<'loading' | 'idle' | 'more' | 'end' | string>('loading');
  const [refreshing, setRefreshing] = useState(false);

  const load = async (reset: boolean) => {
    try {
      const before = reset ? null : rows.at(-1)?.created_at ?? null;
      if (!reset && filter === 'discover') { setState('end'); return; } // discover is ranked, one page
      const page = await fetchFeed(filter, before, 20);
      setRows((r) => (reset ? page : [...r, ...page.filter((p) => !r.some((x) => x.id === p.id))]));
      setState(page.length < 20 ? 'end' : 'idle');
    } catch (e) { setState((e as Error).message); }
  };
  useEffect(() => {
    fetchFeed(filter, null, 20).then((page) => { setRows(page); setState(page.length < 20 ? 'end' : 'idle'); }, (e: Error) => setState(e.message));
  }, [filter]);

  return (
    <FlatList
      data={rows}
      keyExtractor={(a) => String(a.id)}
      contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: insets.bottom + 40, gap: 12 }}
      refreshControl={<RefreshControl tintColor={colors.textSecondary} refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(true); setRefreshing(false); }} />}
      ListHeaderComponent={
        <View style={{ gap: 12, paddingBottom: 4 }}>
          <Segmented items={FILTERS} value={filter} onChange={setFilter} />
          <PostComposer me={me} compact onPosted={() => load(true)} />
          {state === 'loading' && <Loading />}
          {state !== 'loading' && state !== 'idle' && state !== 'more' && state !== 'end' && <Loading error={state} />}
          {state === 'end' && rows.length === 0 && <Txt v="bodyS" color={colors.textTertiary} center>{EMPTY[filter]}</Txt>}
        </View>
      }
      renderItem={({ item }) => <PostCard a={item} me={me} onChange={() => load(true)} />}
      onEndReached={() => { if (state === 'idle') { setState('more'); load(false); } }}
      onEndReachedThreshold={0.4}
      ListFooterComponent={state === 'more' ? <ActivityIndicator color={colors.textTertiary} /> : rows.length > 0 && state === 'end' ? <Txt v="caption" color={colors.textTertiary} center>You’re all caught up.</Txt> : undefined}
    />
  );
}

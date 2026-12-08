import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Hub as ChallengesHub } from '@/components/community/challenges';
import { Groups } from '@/components/community/groups';
import { People } from '@/components/community/people';
import { Rankings } from '@/components/community/rankings';
import { Suggestions } from '@/components/community/suggestions';
import { Icon, type IconName } from '@/components/icon';
import { PlayerAvatar } from '@/components/social';
import { tap, Txt } from '@/components/ui';
import { SERVERS } from '@/data/servers';
import * as ch from '@/lib/challenges';
import { fetchDirectory, fetchFeed, fetchFriends, findPlayers, myServers, photoUrl, useLoad, type Activity } from '@/lib/social';
import { colors, gutter, radius, tint, type } from '@/theme';

export type DiscoverView = 'main' | 'requests' | 'friends' | 'groups' | 'challenges' | 'rankings';
const TITLES: Record<Exclude<DiscoverView, 'main'>, string> = { requests: 'Friend requests', friends: 'Your friends', groups: 'Groups', challenges: 'Challenges', rankings: 'Rankings' };
const TOPICS: { q: string; icon: IconName }[] = [
  { q: 'Fitness', icon: 'dumbbell' }, { q: 'Discipline', icon: 'shield' }, { q: 'Reading', icon: 'book' }, { q: 'Productivity', icon: 'clock' },
  { q: 'Confidence', icon: 'users' }, { q: 'Business', icon: 'wallet' }, { q: 'Calisthenics', icon: 'trophy' }, { q: 'Spiritual', icon: 'sparkles' },
];

/**
 * Discover: one search for people, groups and challenges, then what's worth a look — people you may
 * know, active groups, challenges running now and popular posts. Everything one tap deep.
 */
export function Discover({ me, view, setView, requests }: { me: string; view: DiscoverView; setView: (v: DiscoverView) => void; requests: number }) {
  if (view !== 'main') {
    return (
      <>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to Discover" onPress={() => { tap(); setView('main'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 }}>
          <Icon name="chevL" size={18} /><Txt v="headingM">{TITLES[view]}</Txt>
        </Pressable>
        {view === 'requests' || view === 'friends' ? <People me={me} tab={view} />
          : view === 'groups' ? <Groups me={me} />
          : view === 'challenges' ? <><CreateChallenge /><ChallengesHub /></>
          : <Rankings me={me} />}
      </>
    );
  }
  return <Main me={me} setView={setView} requests={requests} />;
}

function CreateChallenge() {
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/event/new' as never)} style={({ pressed }) => [s.row, { borderWidth: 1, borderColor: colors.borderSubtle, borderRadius: radius.xl, paddingHorizontal: 14 }, pressed && { backgroundColor: colors.bgElevated }]}>
      <View style={s.roundIcon}><Icon name="plus" size={18} /></View>
      <Txt v="bodyMStrong" style={{ flex: 1 }}>Start a challenge</Txt>
      <Icon name="chevR" size={16} color={colors.textTertiary} />
    </Pressable>
  );
}

function Main({ me, setView, requests }: { me: string; setView: (v: DiscoverView) => void; requests: number }) {
  const [q, setQ] = useState('');
  const term = q.trim();
  const friends = useLoad(fetchFriends, [me]);
  const joined = useLoad(() => myServers(me), [me]);

  return (
    <>
      <View style={s.search}>
        <Icon name="search" size={17} color={colors.textTertiary} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search people, groups, challenges" placeholderTextColor={colors.textTertiary} accessibilityLabel="Search people, groups and challenges"
          autoCapitalize="none" autoCorrect={false} returnKeyType="search" maxFontSizeMultiplier={1.3} style={[type.bodyM, { flex: 1, minWidth: 0, height: '100%', color: colors.textPrimary }]} />
        {!!q && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setQ('')}><Icon name="x" size={16} color={colors.textTertiary} /></Pressable>}
      </View>

      {term.length >= 2 ? <Results me={me} q={term} /> : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: gutter, gap: 8 }}>
            {TOPICS.map((t) => (
              <Pressable key={t.q} accessibilityRole="button" accessibilityLabel={`Search ${t.q}`} onPress={() => { tap(); setQ(t.q); }} style={({ pressed }) => [s.topic, pressed && { backgroundColor: colors.bgElevated }]}>
                <Icon name={t.icon} size={14} color={colors.textSecondary} /><Txt v="bodyS" color={colors.textSecondary}>{t.q}</Txt>
              </Pressable>
            ))}
          </ScrollView>

          <View style={s.list}>
            {requests > 0 && <ListRow icon="users" title="Friend requests" badge={requests} onPress={() => setView('requests')} />}
            <ListRow icon="user" title="Your friends" sub={friends.data ? `${friends.data.filter((f) => f.status === 'accepted').length} friends` : undefined} onPress={() => setView('friends')} />
            <ListRow icon="globe" title="Groups" sub={joined.data?.length ? `You’re in ${joined.data.length}` : 'Find your people'} onPress={() => setView('groups')} />
            <ListRow icon="flag" title="Challenges" sub="Join one, or start your own" onPress={() => setView('challenges')} />
            <ListRow icon="trophy" title="Rankings" sub="This week’s most consistent" onPress={() => setView('rankings')} last />
          </View>

          {!friends.loading && !joined.loading && <Suggestions me={me} friends={friends.data ?? []} joined={joined.data ?? []} onSeeAll={(to) => setView(to === 'groups' ? 'groups' : 'friends')} />}
          <ActiveChallenges onAll={() => setView('challenges')} />
          <PopularPosts />
        </>
      )}
    </>
  );
}

function ListRow({ icon, title, sub, badge, onPress, last }: { icon: IconName; title: string; sub?: string; badge?: number; onPress: () => void; last?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}${badge ? `, ${badge} new` : ''}`} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [s.row, { paddingHorizontal: 14 }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSubtle }, pressed && { backgroundColor: colors.bgElevated }]}>
      <View style={s.roundIcon}><Icon name={icon} size={18} color={colors.textSecondary} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="bodyMStrong">{title}</Txt>
        {sub ? <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{sub}</Txt> : null}
      </View>
      {!!badge && <View style={s.badge}><Txt v="caption" color={colors.textOnAccent} style={{ fontWeight: '700' }}>{badge > 99 ? '99+' : badge}</Txt></View>}
      <Icon name="chevR" size={16} color={colors.textTertiary} />
    </Pressable>
  );
}

function SectionTitle({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 }}>
      <Txt v="headingM">{title}</Txt>
      {action && <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress}><Txt v="bodyMStrong" color={colors.accentLight}>{action}</Txt></Pressable>}
    </View>
  );
}

/** Challenges running now, busiest first. */
function ActiveChallenges({ onAll }: { onAll: () => void }) {
  const list = useLoad(() => ch.directory('', '', 'trending').catch(() => []), []);
  const shown = (list.data ?? []).filter((c) => c.status === 'active').slice(0, 4);
  if (!shown.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle title="Active challenges" action="See all" onPress={onAll} />
      {shown.map((c) => <ChallengeRow key={c.id} c={c} />)}
    </View>
  );
}

function ChallengeRow({ c }: { c: ch.ChallengeCard }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(`/event/${c.id}` as never)} style={({ pressed }) => [s.row, pressed && { opacity: 0.75 }]}>
      <View style={[s.square, { backgroundColor: colors.accentSoft }]}><Icon name="flag" size={18} color={colors.steel} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="bodyMStrong" numberOfLines={1}>{c.title}</Txt>
        <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>
          {[`${c.days} days`, `${c.participants} joined`, c.friends_in ? `${c.friends_in} friend${c.friends_in === 1 ? '' : 's'}` : null, ch.categoryLabel(c.category)].filter(Boolean).join(' · ')}
        </Txt>
      </View>
      {c.joined ? <Txt v="caption" color={colors.accentLight}>JOINED</Txt> : <Icon name="chevR" size={16} color={colors.textTertiary} />}
    </Pressable>
  );
}

/** Popular public posts as a grid, like Instagram's Explore. Photos show the photo; text posts their words. */
function PopularPosts() {
  const posts = useLoad(() => fetchFeed('discover', null, 24), []);
  const list = posts.data ?? [];
  if (posts.loading) return <ActivityIndicator color={colors.textTertiary} style={{ paddingVertical: 20 }} />;
  if (!list.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle title="Popular posts" />
      <PostGrid posts={list} />
    </View>
  );
}

/** Three-column grid of posts. Shared with profiles. */
export function PostGrid({ posts, names = true }: { posts: Activity[]; /** Author names on text tiles (off on someone's own profile). */ names?: boolean }) {
  const [w, setW] = useState(0);
  const size = w ? (w - 4) / 3 : 0;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2, marginHorizontal: -gutter + 2 }}>
      {size > 0 && posts.map((p) => <Tile key={p.id} p={p} size={size} name={names} />)}
    </View>
  );
}

function Tile({ p, size, name }: { p: Activity; size: number; name: boolean }) {
  const [uri, setUri] = useState<string | null>(null);
  const media = p.media[0];
  const video = !!media && /\.(mp4|mov)$/.test(media);
  useEffect(() => { if (media && !video) photoUrl(media).then(setUri); }, [media, video]);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Post by ${p.name}: ${p.body.slice(0, 60)}`} onPress={() => router.push(`/activity/${p.id}` as never)}
      style={({ pressed }) => ({ width: size, height: size, backgroundColor: colors.bgSurface, overflow: 'hidden', opacity: pressed ? 0.8 : 1 })}>
      {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={120} /> : (
        <View style={{ flex: 1, padding: 10, gap: 6, justifyContent: 'space-between', backgroundColor: video ? '#05070A' : tint(colors.steel, 0.05) }}>
          {video ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Icon name="play" size={26} color={colors.textSecondary} /></View>
            : <Txt v="bodyS" numberOfLines={5} color={colors.textPrimary}>{p.body}</Txt>}
          {name && <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{p.name}</Txt>}
        </View>
      )}
      {p.media.length > 1 && <View style={{ position: 'absolute', top: 6, right: 6 }}><Icon name="grid" size={13} color="#FFFFFF" /></View>}
    </Pressable>
  );
}

/** Search results: people by name or @username, groups, challenges. */
function Results({ me, q }: { me: string; q: string }) {
  const [debounced, setDebounced] = useState(q);
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 300); return () => clearTimeout(t); }, [q]);
  const people = useLoad(() => findPlayers(debounced.replace(/^@/, '')), [debounced]);
  const dir = useLoad(() => fetchDirectory(debounced), [debounced]);
  const challenges = useLoad(() => ch.directory(debounced, '', 'all').catch(() => []), [debounced]);
  const lower = debounced.toLowerCase();
  const official = SERVERS.filter((sv) => sv.name.toLowerCase().includes(lower) || sv.blurb.toLowerCase().includes(lower)).slice(0, 4);
  const groups = [...(dir.data ?? []).map((g) => ({ id: g.id, name: g.name, icon: g.icon as IconName, color: g.color, sub: `${g.members} member${g.members === 1 ? '' : 's'}${g.description ? ` · ${g.description}` : ''}` })),
    ...official.map((sv) => ({ id: sv.id, name: sv.name, icon: sv.icon, color: sv.color, sub: sv.blurb }))].slice(0, 6);
  const ppl = (people.data ?? []).filter((p) => p.id !== me).slice(0, 8);
  const chs = (challenges.data ?? []).filter((c) => c.status === 'active').slice(0, 4);
  const loading = people.loading || dir.loading || challenges.loading;
  const none = !loading && !ppl.length && !groups.length && !chs.length;
  return (
    <>
      {loading && !ppl.length && <ActivityIndicator color={colors.textTertiary} style={{ paddingVertical: 12 }} />}
      {ppl.length > 0 && (
        <View style={{ gap: 2 }}>
          <Txt v="caption" color={colors.textTertiary}>PEOPLE</Txt>
          {ppl.map((p) => (
            <Pressable key={p.id} accessibilityRole="link" onPress={() => router.push(`/player/${p.id}` as never)} style={({ pressed }) => [s.row, pressed && { opacity: 0.75 }]}>
              <PlayerAvatar name={p.name} crest={p.crest} size={44} userId={p.id} hideLevel />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="bodyMStrong" numberOfLines={1}>{p.username || p.name}</Txt>
                <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{[p.username ? p.name : null, p.crest.level ? `Level ${p.crest.level}` : null].filter(Boolean).join(' · ')}</Txt>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      {groups.length > 0 && (
        <View style={{ gap: 2 }}>
          <Txt v="caption" color={colors.textTertiary}>GROUPS</Txt>
          {groups.map((g) => (
            <Pressable key={g.id} accessibilityRole="link" onPress={() => router.push(`/server/${g.id}` as never)} style={({ pressed }) => [s.row, pressed && { opacity: 0.75 }]}>
              <View style={[s.square, { backgroundColor: tint(g.color.length === 7 ? g.color : '#FFFFFF', 0.16) }]}><Icon name={g.icon} size={20} color={g.color} /></View>
              <View style={{ flex: 1, minWidth: 0 }}><Txt v="bodyMStrong" numberOfLines={1}>{g.name}</Txt><Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{g.sub}</Txt></View>
            </Pressable>
          ))}
        </View>
      )}
      {chs.length > 0 && (
        <View style={{ gap: 2 }}>
          <Txt v="caption" color={colors.textTertiary}>CHALLENGES</Txt>
          {chs.map((c) => <ChallengeRow key={c.id} c={c} />)}
        </View>
      )}
      {none && (
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: 24 }}>
          <Icon name="search" size={26} color={colors.textTertiary} />
          <Txt v="bodyMStrong">No results for “{q}”</Txt>
          <Txt v="bodyS" color={colors.textTertiary} center>Try a username, a group name or a topic like “reading”.</Txt>
        </View>
      )}
    </>
  );
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, paddingHorizontal: 14, borderRadius: radius.lg, backgroundColor: colors.bgElevated },
  topic: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
  list: { borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  roundIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
  square: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: colors.steel, alignItems: 'center', justifyContent: 'center' },
});

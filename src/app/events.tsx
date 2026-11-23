import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { ChallengeCardView, HistoryCard } from '@/components/challenges';
import { Loading, Segmented, SignedIn } from '@/components/social';
import { Card, Chip, IconButton, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { CATEGORIES, directory, history, type DirectoryFilter } from '@/lib/challenges';
import { useLoad } from '@/lib/social';
import { colors, radius, type } from '@/theme';

const FILTERS: { id: DirectoryFilter; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'trending', label: 'Trending' }, { id: 'popular', label: '30 days' },
  { id: 'beginner', label: 'Beginner' }, { id: 'team', label: 'Teams' }, { id: 'friends', label: 'Friends' },
];

/** Community challenges: discover and join, or see your own. Anyone can create one. */
export default function Challenges() {
  return (
    <Screen>
      <TopBar title="Challenges" right={<IconButton icon="plus" label="Create a challenge" onPress={() => router.push('/event/new' as never)} />} />
      <SignedIn>{() => <Hub />}</SignedIn>
    </Screen>
  );
}

function Hub() {
  const [tab, setTab] = useState<'discover' | 'mine'>('discover');
  return (
    <>
      <Segmented items={[{ id: 'discover', label: 'Discover' }, { id: 'mine', label: 'My challenges' }] as const} value={tab} onChange={setTab} />
      {tab === 'discover' ? <Discover /> : <Mine />}
    </>
  );
}

function Discover() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [filter, setFilter] = useState<DirectoryFilter>('all');
  const list = useLoad(() => directory(q.trim(), cat, filter), [q, cat, filter]);
  return (
    <>
      <TextInput value={q} onChangeText={setQ} placeholder="Search challenges" placeholderTextColor={colors.textTertiary} accessibilityLabel="Search challenges"
        style={[type.bodyM, { height: 44, paddingHorizontal: 16, borderRadius: radius.pill, color: colors.textPrimary, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }]} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FILTERS.map((f) => <Chip key={f.id} label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="Any category" selected={!cat} onPress={() => setCat('')} />
        {CATEGORIES.map((c) => <Chip key={c.id} label={c.label} selected={cat === c.id} onPress={() => setCat(cat === c.id ? '' : c.id)} />)}
      </ScrollView>
      {list.loading ? <Loading /> : list.error ? <Loading error={list.error} /> : (list.data ?? []).length === 0 ? (
        <Card style={{ gap: 6 }}>
          <Txt v="headingS">Nothing here yet</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Start one — pick a template and invite a few friends. It takes a minute.</Txt>
        </Card>
      ) : <View style={{ gap: 10 }}>{list.data!.map((c) => <ChallengeCardView key={c.id} c={c} onJoined={list.reload} />)}</View>}
      <Txt v="caption" color={colors.textTertiary} center>Creating and joining challenges is free for everyone. Premium never affects results.</Txt>
    </>
  );
}

function Mine() {
  const h = useLoad(history, []);
  if (h.loading) return <Loading />;
  if (h.error) return <Loading error={h.error} />;
  const all = h.data ?? [];
  const active = all.filter((x) => x.state === 'active' || x.state === 'upcoming');
  const done = all.filter((x) => x.state === 'completed');
  const past = all.filter((x) => ['ended', 'left', 'cancelled'].includes(x.state));
  const rewards = all.reduce((a, x) => a + x.awards, 0);
  const best = all.reduce((a, x) => Math.max(a, x.best), 0);
  return (
    <>
      <Row gap={8}>
        {[[String(active.length), 'Active'], [String(done.length), 'Completed'], [String(best), 'Best streak'], [String(rewards), 'Rewards']].map(([v, k]) => (
          <Card key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, gap: 2 }}><Txt v="hudM">{v}</Txt><Txt v="caption" color={colors.textTertiary}>{k}</Txt></Card>
        ))}
      </Row>
      {all.length === 0 && <Card><Txt v="bodyS" color={colors.textSecondary}>You haven’t joined a challenge yet. Find one in Discover, or create your own.</Txt></Card>}
      {active.length > 0 && <><SectionHeader title="Active" /><View style={{ gap: 10 }}>{active.map((x) => <HistoryCard key={x.id} h={x} />)}</View></>}
      {done.length > 0 && <><SectionHeader title="Completed" /><View style={{ gap: 10 }}>{done.map((x) => <HistoryCard key={x.id} h={x} />)}</View></>}
      {past.length > 0 && <><SectionHeader title="Past" /><View style={{ gap: 10 }}>{past.map((x) => <HistoryCard key={x.id} h={x} />)}</View></>}
      <Txt v="caption" color={colors.textTertiary} center>Your achievements stay here even if you miss days or leave a challenge.</Txt>
    </>
  );
}

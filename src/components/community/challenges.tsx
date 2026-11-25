import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { ChallengeCardView, HistoryCard } from '@/components/challenges';
import { EmptyPanel } from '@/components/community/empty';
import { Icon } from '@/components/icon';
import { PressScale } from '@/components/motion';
import { Loading, Segmented } from '@/components/social';
import { Card, Row, SectionHeader, tap, Txt } from '@/components/ui';
import { CATEGORIES, directory, history, type DirectoryFilter } from '@/lib/challenges';
import { useLoad } from '@/lib/social';
import { colors, fonts, radius, type } from '@/theme';

const FILTERS: { id: DirectoryFilter; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'trending', label: 'Trending' }, { id: 'popular', label: '30 days' },
  { id: 'beginner', label: 'Beginner' }, { id: 'team', label: 'Teams' }, { id: 'friends', label: 'Friends' },
];

/** Sort/filter pill; the chosen one fills white like ASCEND's primary button. */
function FilterPill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <PressScale onPress={() => { tap(); onPress(); }} accessibilityRole="tab" accessibilityState={{ selected: on }} scaleTo={0.95}
      style={{ justifyContent: 'center', height: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder, backgroundColor: on ? colors.accent : colors.glassCard }}>
      <Txt v="bodyS" numberOfLines={1} maxFontSizeMultiplier={1.15} color={on ? colors.textOnAccent : colors.textPrimary} style={{ fontFamily: on ? fonts.semibold : fonts.medium }}>{label}</Txt>
    </PressScale>
  );
}

/** Category tab: quiet text with an underline when chosen, so it reads as a second level under the pills. */
function CategoryTab({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="tab" accessibilityState={{ selected: on }} hitSlop={6} style={{ paddingVertical: 6, alignItems: 'center', gap: 6 }}>
      <Txt v="bodyMStrong" numberOfLines={1} maxFontSizeMultiplier={1.15} color={on ? colors.textPrimary : colors.textTertiary}>{label}</Txt>
      <View style={{ height: 2, alignSelf: 'stretch', borderRadius: 1, backgroundColor: on ? colors.accent : 'transparent' }} />
    </Pressable>
  );
}

/** Discover and join community challenges, or see your own. */
export function Hub() {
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        <Icon name="search" size={16} color={colors.textTertiary} />
        <TextInput maxFontSizeMultiplier={1.3} value={q} onChangeText={setQ} placeholder="Search challenges" placeholderTextColor={colors.textTertiary} accessibilityLabel="Search challenges"
          style={[type.bodyM, { flex: 1, minWidth: 0, height: '100%', color: colors.textPrimary }]} />
        {q ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setQ('')}><Icon name="x" size={14} color={colors.textTertiary} /></Pressable> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {FILTERS.map((f) => <FilterPill key={f.id} label={f.label} on={filter === f.id} onPress={() => setFilter(f.id)} />)}
      </ScrollView>
      <View style={{ marginTop: -4 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 18 }}>
          <CategoryTab label="Any category" on={!cat} onPress={() => setCat('')} />
          {CATEGORIES.map((c) => <CategoryTab key={c.id} label={c.label} on={cat === c.id} onPress={() => setCat(cat === c.id ? '' : c.id)} />)}
        </ScrollView>
        <View style={{ height: 1, backgroundColor: colors.borderSubtle, marginTop: -1 }} />
      </View>
      {list.loading ? <Loading /> : list.error ? <Loading error={list.error} /> : (list.data ?? []).length === 0 ? (
        <EmptyPanel icon="flag" title="Nothing here yet" body="Start one — pick a template and invite a few friends. It takes a minute."
          primary={{ label: 'Create a challenge', icon: 'plus', onPress: () => router.push('/event/new' as never) }} />
      ) : <View style={{ gap: 10 }}>{list.data!.map((c) => <ChallengeCardView key={c.id} c={c} onJoined={list.reload} />)}</View>}
      <Txt v="caption" color={colors.textTertiary} center>Joining challenges is free for everyone. Creating your own unlocks at 2,500 XP. Premium never affects results.</Txt>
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

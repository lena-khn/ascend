import { router } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { LeagueBadge, Loading, SignedIn } from '@/components/social';
import { Button, Card, Row, Screen, TopBar, Txt } from '@/components/ui';
import { fetchLastSeason, leagueById, useLoad } from '@/lib/social';
import { colors } from '@/theme';

/** Season results: where you finished, and whether you moved league. */
export default function SeasonResults() {
  return (
    <Screen>
      <TopBar title="Season results" />
      <SignedIn>{() => <Results />}</SignedIn>
    </Screen>
  );
}

function Results() {
  const r = useLoad(fetchLastSeason, []);
  if (r.loading) return <Loading />;
  if (r.error) return <Loading error={r.error} />;
  if (!r.data) return <Card><Txt v="headingS">No finished season yet</Txt><Txt v="bodyS" color={colors.textSecondary}>Your first results appear when this month’s season ends.</Txt></Card>;
  const d = r.data;
  const from = leagueById(d.league);
  const to = leagueById(d.next_league);
  const moved = from.min === to.min ? 'stay' : to.min > from.min ? 'up' : 'down';
  return (
    <>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
        <Txt v="hudS" color={colors.textSecondary}>{new Date(d.season + 'T00:00:00Z').toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).toUpperCase()}</Txt>
        <Row gap={16}><LeagueBadge id={from.id} size={56} /><Icon name="chevR" size={20} color={colors.textTertiary} /><LeagueBadge id={to.id} size={72} /></Row>
        <Txt v="poster" center>{moved === 'up' ? `PROMOTED TO ${to.name.toUpperCase()}` : moved === 'down' ? `${to.name.toUpperCase()} LEAGUE` : `STAYING IN ${to.name.toUpperCase()}`}</Txt>
        <Txt v="bodyM" color={colors.textSecondary} center>{moved === 'down' ? 'A fairer league for a fresh start. Most players bounce back within a season.' : moved === 'up' ? 'Real consistency, real promotion.' : 'Solid season. The promotion zone is the top 20%.'}</Txt>
      </View>
      <Row gap={10}>
        {[[`#${d.place}`, `of ${d.players}`], [d.xp.toLocaleString('en-US'), 'season XP']].map(([v, l]) => (
          <Card key={l} style={{ flex: 1, alignItems: 'center' }}><Txt v="hudL">{v}</Txt><Txt v="caption" color={colors.textTertiary}>{l}</Txt></Card>
        ))}
      </Row>
      <Button label="See this season" onPress={() => router.replace('/leaderboard')} />
    </>
  );
}

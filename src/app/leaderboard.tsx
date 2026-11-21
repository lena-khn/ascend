import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { LeagueBadge, Loading, MEDALS, PlayerAvatar, PlayerRow, Podium, Segmented, SignedIn } from '@/components/social';
import { Card, Row, Screen, tap, TopBar, Txt } from '@/components/ui';
import { fetchBoard, fetchGuildBoard, fetchMyLeague, fetchMyPlace, LEAGUES, leagueById, season, useLoad, type GuildRow } from '@/lib/social';
import { colors, radius, tint } from '@/theme';

const SCOPES = [
  { id: 'league', label: 'My league' }, { id: 'global', label: 'Global' }, { id: 'country', label: 'Country' },
  { id: 'friends', label: 'Friends' }, { id: 'guilds', label: 'Guilds' },
] as const;
const PERIODS = [{ id: 'week', label: 'Weekly' }, { id: 'season', label: 'Season' }, { id: 'all', label: 'All time' }] as const;
type Scope = (typeof SCOPES)[number]['id'];
type Period = (typeof PERIODS)[number]['id'];

/** Competitive rankings: season, league, filters, podium and your own place. */
export default function Rankings() {
  return (
    <Screen>
      <TopBar title="Rankings" />
      <SignedIn>{(me) => <Board me={me} />}</SignedIn>
    </Screen>
  );
}

function Board({ me }: { me: string }) {
  const [scope, setScope] = useState<Scope>('league');
  const [period, setPeriod] = useState<Period>('season');
  const sz = season();
  const league = useLoad(() => fetchMyLeague(me), [me]);
  const mySeason = useLoad(() => fetchMyPlace('league', 'season'), [me]);
  const board = useLoad(() => (scope === 'guilds' ? Promise.resolve([]) : fetchBoard(scope, period)), [scope, period]);
  const guilds = useLoad(() => (scope === 'guilds' ? fetchGuildBoard() : Promise.resolve([] as GuildRow[])), [scope]);
  const mine = useLoad(() => (scope === 'guilds' ? Promise.resolve(null) : fetchMyPlace(scope, period)), [scope, period]);
  const l = leagueById(league.data);
  const next = LEAGUES[LEAGUES.findIndex((x) => x.id === l.id) + 1];
  const players = mySeason.data?.players ?? 0;
  const zone = Math.max(1, Math.ceil(players * 0.2));
  const rows = board.data ?? [];
  const meVisible = rows.slice(0, 20).some((r) => r.user_id === me);

  return (
    <>
      {/* Season header */}
      <View style={{ borderRadius: radius.xxl, overflow: 'hidden', borderWidth: 1, borderColor: tint(l.color, 0.5) }}>
        <LinearGradient colors={[tint(l.color, 0.22), colors.heroMid, colors.bgBase]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={{ padding: 16, gap: 12 }}>
          <Row between>
            <Txt v="hudS" color={colors.textSecondary}>SEASON · {sz.name.toUpperCase()}</Txt>
            <Row gap={6}><Icon name="clock" size={14} color={colors.textSecondary} /><Txt v="hudS" color={colors.textSecondary}>{sz.daysLeft}D {sz.hoursLeft}H LEFT</Txt></Row>
          </Row>
          <Row gap={14}>
            <LeagueBadge id={l.id} size={56} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="poster" style={{ fontSize: 24, lineHeight: 28 }}>{l.name.toUpperCase()} LEAGUE</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>{mySeason.data ? `#${mySeason.data.place} of ${players} · ${mySeason.data.xp.toLocaleString('en-US')} season XP` : 'Earn XP this season to get placed'}</Txt>
            </View>
          </Row>
          {mySeason.data && players >= 5 && (
            <View style={{ gap: 6 }}>
              <ProgressBar progress={Math.min(1, (players - mySeason.data.place + 1) / Math.max(1, players - zone + 1))} height={6} color={l.color} />
              <Txt v="bodyS" color={colors.textSecondary}>{mySeason.data.place <= zone ? `In the promotion zone${next ? ` for ${next.name}` : ''}. Keep it steady.` : `Top ${zone} get promoted${next ? ` to ${next.name}` : ''}. You’re ${mySeason.data.place - zone} places away.`}</Txt>
            </View>
          )}
          {mySeason.data && players < 5 && <Txt v="bodyS" color={colors.textSecondary}>Promotion and drop zones start when 5+ players are in your league this season.</Txt>}
        </LinearGradient>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {SCOPES.map((x) => (
          <Pressable key={x.id} onPress={() => { tap(); setScope(x.id); }} style={{ height: 36, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center', borderWidth: 1, borderColor: scope === x.id ? colors.accent : colors.glassBorder, backgroundColor: scope === x.id ? colors.accentSoft : colors.glassCard }}>
            <Txt v="bodyS" color={scope === x.id ? colors.textPrimary : colors.textSecondary}>{x.label}</Txt>
          </Pressable>
        ))}
      </ScrollView>
      {scope !== 'guilds' && <Segmented items={PERIODS} value={period} onChange={setPeriod} />}

      {scope === 'guilds' ? (
        guilds.loading ? <Loading /> : guilds.error ? <Loading error={guilds.error} /> : !guilds.data?.length ? (
          <Card style={{ alignItems: 'center', gap: 8 }}><Txt v="headingS">No guilds yet</Txt><Txt v="bodyS" color={colors.textSecondary} center>Be the first to found one.</Txt></Card>
        ) : (
          <View style={{ gap: 8 }}>
            {guilds.data.map((g) => (
              <Pressable key={g.guild_id} onPress={() => router.push(`/guild/${g.guild_id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: g.place <= 3 ? MEDALS[g.place - 1] : colors.glassBorder }}>
                <Txt v="hudM" color={g.place <= 3 ? MEDALS[g.place - 1] : colors.textSecondary} style={{ width: 28, textAlign: 'center' }}>{g.place}</Txt>
                <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: tint(g.color, 0.2), alignItems: 'center', justifyContent: 'center' }}><Icon name={g.emblem as never} size={20} color={g.color} /></View>
                <View style={{ flex: 1 }}><Txt v="bodyMStrong">{g.name}</Txt><Txt v="caption" color={colors.textTertiary}>Level {g.level} · {g.members} members</Txt></View>
                <Txt v="hudS">{g.season_xp.toLocaleString('en-US')}</Txt>
              </Pressable>
            ))}
          </View>
        )
      ) : board.loading ? <Loading /> : board.error ? <Loading error={board.error} /> : rows.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
          <Icon name="trophy" size={26} color={colors.accentLight} />
          <Txt v="headingS" center>No one on this board yet</Txt>
          <Txt v="bodyS" color={colors.textSecondary} center>{scope === 'friends' ? 'Add friends to compare progress.' : 'Complete a mission to put your name on it.'}</Txt>
        </Card>
      ) : (
        <>
          <Podium rows={rows} me={me} />
          <View style={{ gap: 8 }}>{rows.slice(3, 20).map((r) => <PlayerRow key={r.user_id} r={r} me={me} />)}</View>
        </>
      )}

      {/* Your own position, always visible */}
      {scope !== 'guilds' && mine.data && !meVisible && (
        <Card accent={colors.accent} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Txt v="hudM" color={colors.accentLight}>#{mine.data.place}</Txt>
          <PlayerAvatar name="You" size={36} />
          <View style={{ flex: 1 }}><Txt v="bodyMStrong">You</Txt><Txt v="caption" color={colors.textTertiary}>of {mine.data.players} players</Txt></View>
          <Txt v="hudS">{mine.data.xp.toLocaleString('en-US')} XP</Txt>
        </Card>
      )}

      <Card style={{ gap: 6 }}>
        <Txt v="headingS">Fair play</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>Ranked by capped XP from real missions (300 a day), so consistency wins, not grinding or less sleep. Private activity is never ranked, and Premium can’t buy XP or places.</Txt>
      </Card>
      <Row gap={10}>
        <Pressable onPress={() => router.push('/season' as never)} style={{ flex: 1, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}><Txt v="bodyS">Last season</Txt></Pressable>
        <Pressable onPress={() => router.push('/leagues' as never)} style={{ flex: 1, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}><Txt v="bodyS">All leagues</Txt></Pressable>
      </Row>
    </>
  );
}

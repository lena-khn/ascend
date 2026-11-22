import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { LeagueBadge, Loading, MEDALS, PlayerAvatar, PlayerRow, Podium, Segmented, SignedIn, XpTag } from '@/components/social';
import { Card, Row, Screen, tap, TopBar, Txt } from '@/components/ui';
import { fetchBoard, fetchGuildBoard, fetchMyLeague, fetchMyPlace, LEAGUES, leagueById, season, useLoad, type BoardRow } from '@/lib/social';
import { useSession } from '@/lib/sync';
import { streak, useApp } from '@/store/app';
import { colors, radius, soft, tint } from '@/theme';

const PERIODS = [{ id: 'week', label: 'This week' }, { id: 'season', label: 'This month' }, { id: 'all', label: 'All time' }] as const;
const SCOPES = [{ id: 'league', label: 'My league' }, { id: 'global', label: 'Global' }, { id: 'friends', label: 'Friends' }, { id: 'country', label: 'Country' }, { id: 'guilds', label: 'Guilds' }] as const;
type Period = (typeof PERIODS)[number]['id'];
type Scope = (typeof SCOPES)[number]['id'];

/**
 * The leaderboard: one period switch, one scope switch, a podium for the top three, the rest
 * as a short list — and your own place always pinned at the bottom of the screen.
 */
export default function Leaderboard() {
  const session = useSession();
  const [period, setPeriod] = useState<Period>('week');
  const [scope, setScope] = useState<Scope>('league');
  const me = session?.user.id;
  const mine = useLoad(() => (me && scope !== 'guilds' ? fetchMyPlace(scope, period) : Promise.resolve(null)), [me, scope, period]);
  const name = useApp((s) => s.profile.name);
  const days = useApp((s) => streak(s));

  return (
    <Screen footer={me && mine.data && scope !== 'guilds' ? <MyRow place={mine.data.place} players={mine.data.players} xp={mine.data.xp} name={name} streakDays={days} /> : undefined}>
      <TopBar />
      <View style={{ gap: 4 }}>
        <Txt v="displayM">Leaderboard</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>Earn XP from real missions, keep your streak, climb your league.</Txt>
      </View>
      <SignedIn>{(uid) => <Board me={uid} period={period} setPeriod={setPeriod} scope={scope} setScope={setScope} />}</SignedIn>
    </Screen>
  );
}

function Board({ me, period, setPeriod, scope, setScope }: { me: string; period: Period; setPeriod: (p: Period) => void; scope: Scope; setScope: (s: Scope) => void }) {
  const [how, setHow] = useState(false);
  const sz = season();
  const league = useLoad(() => fetchMyLeague(me), [me]);
  const seasonPlace = useLoad(() => fetchMyPlace('league', 'season'), [me]);
  const board = useLoad(() => (scope === 'guilds' ? Promise.resolve([] as BoardRow[]) : fetchBoard(scope, period, 50)), [scope, period]);
  const guilds = useLoad(() => (scope === 'guilds' ? fetchGuildBoard() : Promise.resolve([])), [scope]);
  const l = leagueById(league.data);
  const next = LEAGUES[LEAGUES.findIndex((x) => x.id === l.id) + 1];
  const players = seasonPlace.data?.players ?? 0;
  const zone = Math.max(1, Math.ceil(players * 0.2));
  const rows = board.data ?? [];

  return (
    <>
      <Segmented items={PERIODS} value={period} onChange={setPeriod} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {SCOPES.map((x) => (
          <Pressable key={x.id} onPress={() => { tap(); setScope(x.id); }} style={{ height: 34, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center', borderWidth: 1, borderColor: scope === x.id ? colors.accent : colors.borderSubtle, backgroundColor: scope === x.id ? colors.bgSurface : 'transparent' }}>
            <Txt v="bodyS" color={scope === x.id ? colors.textPrimary : colors.textSecondary}>{x.label}</Txt>
          </Pressable>
        ))}
      </ScrollView>

      {/* League strip: where you stand this season, in one line */}
      <Pressable onPress={() => router.push('/leagues' as never)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }, soft]}>
        <LeagueBadge id={l.id} size={36} />
        <View style={{ flex: 1, gap: 4 }}>
          <Row between><Txt v="bodyMStrong">{l.name} League</Txt><Txt v="caption" color={colors.textTertiary}>{sz.daysLeft}d {sz.hoursLeft}h left</Txt></Row>
          {seasonPlace.data && players >= 5 ? (
            <>
              <ProgressBar progress={Math.min(1, (players - seasonPlace.data.place + 1) / Math.max(1, players - zone + 1))} height={5} color={l.color} />
              <Txt v="caption" color={colors.textSecondary}>{seasonPlace.data.place <= zone ? `Promotion zone${next ? ` · ${next.name} next month` : ''}` : `${seasonPlace.data.place - zone} places from promotion`}</Txt>
            </>
          ) : <Txt v="caption" color={colors.textSecondary}>{seasonPlace.data ? `#${seasonPlace.data.place} of ${players} this month · zones start at 5 players` : 'Finish a mission to get placed'}</Txt>}
        </View>
        <Icon name="chevR" size={16} color={colors.textTertiary} />
      </Pressable>

      {scope === 'guilds' ? (
        guilds.loading ? <Loading /> : !guilds.data?.length ? (
          <Card style={{ alignItems: 'center', gap: 8 }}><Txt v="headingS">No guilds yet</Txt><Txt v="bodyS" color={colors.textSecondary} center>Found one and climb together.</Txt></Card>
        ) : (
          <View style={{ gap: 8 }}>
            {guilds.data.map((g) => (
              <Pressable key={g.guild_id} onPress={() => router.push(`/guild/${g.guild_id}` as never)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: g.place <= 3 ? 1.5 : 1, borderColor: g.place <= 3 ? MEDALS[g.place - 1] : colors.glassBorder }, soft]}>
                <Txt v="hudM" color={g.place <= 3 ? MEDALS[g.place - 1] : colors.textTertiary} style={{ width: 28, textAlign: 'center' }}>{g.place}</Txt>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: tint(g.color, 0.14), alignItems: 'center', justifyContent: 'center' }}><Icon name={g.emblem as never} size={20} color={g.color} /></View>
                <View style={{ flex: 1 }}><Txt v="bodyMStrong">{g.name}</Txt><Txt v="caption" color={colors.textTertiary}>Level {g.level} · {g.members} members</Txt></View>
                <XpTag xp={g.season_xp} />
              </Pressable>
            ))}
          </View>
        )
      ) : board.loading ? <Loading /> : board.error ? <Loading error={board.error} /> : rows.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
          <Icon name="trophy" size={26} color={colors.gold} />
          <Txt v="headingS" center>No one here yet</Txt>
          <Txt v="bodyS" color={colors.textSecondary} center>{scope === 'friends' ? 'Add friends to compare your progress.' : 'Finish a mission to be the first on this board.'}</Txt>
        </Card>
      ) : (
        <>
          <View style={{ paddingTop: 10 }}><Podium rows={rows} me={me} /></View>
          <View style={{ gap: 8 }}>{rows.slice(3).map((r) => <PlayerRow key={r.user_id} r={r} me={me} />)}</View>
        </>
      )}

      {/* How points are earned */}
      <Pressable onPress={() => { tap(); setHow(!how); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', paddingVertical: 8 }}>
        <Icon name="sparkles" size={14} color={colors.textSecondary} /><Txt v="bodyS" color={colors.textSecondary}>How ranking points work</Txt>
      </Pressable>
      {how && (
        <Card style={{ gap: 8 }}>
          {[
            'You earn XP only by completing real missions, workouts, reading, focus sessions and challenges.',
            'At most 300 XP counts per day, so steady days beat one big grind.',
            'Reflections and spiritual practice are private and never ranked.',
            'Leagues: you compete with players at your level. Each month the top 20% move up.',
            'Premium never buys XP, places or leagues.',
          ].map((t) => <Row key={t} gap={10} style={{ alignItems: 'flex-start' }}><Icon name="check" size={14} color={colors.gold} /><Txt v="bodyS" style={{ flex: 1 }}>{t}</Txt></Row>)}
        </Card>
      )}
      <Row gap={10}>
        <Pressable onPress={() => router.push('/season' as never)} style={{ flex: 1, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}><Txt v="bodyS">Last season</Txt></Pressable>
        <Pressable onPress={() => router.push('/leagues' as never)} style={{ flex: 1, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}><Txt v="bodyS">All leagues</Txt></Pressable>
      </Row>
    </>
  );
}

/** Your place, pinned to the bottom so you never scroll to find yourself. */
function MyRow({ place, players, xp, name, streakDays }: { place: number; players: number; xp: number; name: string; streakDays: number }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.gold, backgroundColor: colors.bgSurface }, soft]}>
      <Txt v="hudM" color={colors.gold} style={{ width: 34, textAlign: 'center' }}>{place}</Txt>
      <PlayerAvatar name={name || 'You'} size={40} ring={colors.gold} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="bodyMStrong">You</Txt>
        <Txt v="caption" color={colors.textSecondary}>of {players} player{players === 1 ? '' : 's'}{streakDays ? ` · 🔥 ${streakDays} day streak` : ''}</Txt>
      </View>
      <XpTag xp={xp} />
    </View>
  );
}

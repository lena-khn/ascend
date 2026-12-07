import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, ScrollView, Share, View } from 'react-native';

import { BoardSkeleton, LeaderRow, Podium } from '@/components/community/podium';
import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { LeagueBadge, Loading, MEDALS, PlayerAvatar, Segmented, XpTag } from '@/components/social';
import { Button, Card, IconButton, Row, tap, Txt } from '@/components/ui';
import { fetchBoard, fetchGuildBoard, fetchMyLeague, fetchMyPlace, LEAGUES, leagueById, liveMyXp, season, useLoad, type BoardRow } from '@/lib/social';
import { useApp } from '@/store/app';
import { colors, radius, soft, tint } from '@/theme';

// 'season' is the calendar month (the same window leagues use). 'all' is lifetime XP, kept as its
// own board so it never mixes with the period rankings.
const PERIODS = [{ id: 'today', label: 'Today' }, { id: 'week', label: 'Week' }, { id: 'season', label: 'Month' }, { id: 'all', label: 'All time' }] as const;
const SCOPES = [{ id: 'league', label: 'My league' }, { id: 'global', label: 'Global' }, { id: 'friends', label: 'Friends' }, { id: 'country', label: 'Country' }, { id: 'guilds', label: 'Guilds' }] as const;
export type Period = (typeof PERIODS)[number]['id'];
export type Scope = (typeof SCOPES)[number]['id'];
export type MyPlace = { place: number; players: number; xp: number };
type BoardData = { rows: BoardRow[]; mine: MyPlace | null };

const BOARD_SIZE = 50;
const POLL_MS = 30_000;
const WHEN: Record<Period, string> = { today: 'today', week: 'this week', season: 'this month', all: 'of all time' };

// Last result per board, so switching back to a tab is instant (it still refreshes in the background).
const cache = new Map<string, BoardData>();

/**
 * The board for one scope + period, from the server's `leaderboard` / `my_place` RPCs (server-checked
 * XP only). Re-ranks when your own XP lands (realtime), when the screen regains focus, and every 30s
 * while it's open, so other players' progress shows up too.
 */
export function useBoard(me: string, scope: Scope, period: Period) {
  const key = `${me}|${scope}|${period}`;
  const [state, setState] = useState<{ key: string; data: BoardData | null; error: string | null; loading: boolean }>(() => ({ key, data: cache.get(key) ?? null, error: null, loading: true }));
  const seq = useRef(0);

  const load = useCallback(async (silent: boolean) => {
    if (scope === 'guilds') return;
    const n = ++seq.current;
    if (!silent) setState({ key, data: cache.get(key) ?? null, error: null, loading: true });
    try {
      const [rows, mine] = await Promise.all([fetchBoard(scope, period, BOARD_SIZE), fetchMyPlace(scope, period)]);
      const data = { rows: rows ?? [], mine };
      cache.set(key, data);
      if (n === seq.current) setState({ key, data, error: null, loading: false });
    } catch (e) {
      if (n === seq.current) setState((s) => ({ key, data: s.key === key ? s.data : null, error: (e as Error).message || 'Network error', loading: false }));
    }
  }, [key, scope, period]);

  // Load on focus and on every scope/period change; poll quietly while visible and the app is active.
  useFocusEffect(useCallback(() => {
    load(false);
    const t = setInterval(() => { if (AppState.currentState === 'active') load(true); }, POLL_MS);
    return () => clearInterval(t);
  }, [load]));

  // Your own XP: realtime from the server, with a fallback after local progress syncs (sync waits ~4s).
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const soon = (ms: number) => { if (t) clearTimeout(t); t = setTimeout(() => load(true), ms); };
    const stopLive = liveMyXp(me, () => soon(500));
    let count = useApp.getState().xp.length;
    const stopLocal = useApp.subscribe((s) => { if (s.xp.length !== count) { count = s.xp.length; soon(6500); } });
    return () => { stopLive(); stopLocal(); if (t) clearTimeout(t); };
  }, [me, load]);

  const current = state.key === key ? state : { key, data: cache.get(key) ?? null, error: null, loading: true };
  return { ...current, reload: () => load(false) };
}
export type BoardState = ReturnType<typeof useBoard>;

/** Opens the system share sheet with your real place; on web without a share sheet, copies it instead. */
export async function shareRanking(mine: MyPlace | null, scope: Scope, period: Period): Promise<string | null> {
  const scopeName = SCOPES.find((s) => s.id === scope)?.label.toLowerCase() ?? 'global';
  const message = mine
    ? `I'm #${mine.place} of ${mine.players} on the ASCEND ${scope === 'league' ? 'league' : scopeName} leaderboard ${WHEN[period]} with ${mine.xp.toLocaleString('en-US')} XP — earned from real missions, not bought.`
    : `I'm building discipline on ASCEND. Every XP point comes from real missions — come climb the leaderboard with me.`;
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && !navigator.share) {
      await navigator.clipboard?.writeText(message);
      return 'Copied to clipboard';
    }
    await Share.share({ message, title: 'My ASCEND ranking' });
    return null;
  } catch {
    try { await navigator.clipboard?.writeText(message); return 'Copied to clipboard'; } catch { return 'Sharing isn’t available here'; }
  }
}

/** Rankings inside Community: the same board, with its own share button. */
export function Rankings({ me }: { me: string }) {
  const [period, setPeriod] = useState<Period>('week');
  const [scope, setScope] = useState<Scope>('league');
  const board = useBoard(me, scope, period);
  const [note, setNote] = useState<string | null>(null);
  const share = async () => { setNote(await shareRanking(board.data?.mine ?? null, scope, period)); };
  return <Board me={me} board={board} period={period} setPeriod={setPeriod} scope={scope} setScope={setScope} onShare={share} note={note} showMine />;
}

function periodCaption(period: Period, now = new Date()) {
  if (period === 'today') {
    const left = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime();
    return `Resets in ${Math.floor(left / 3_600_000)}h ${Math.floor((left % 3_600_000) / 60_000)}m (UTC)`;
  }
  if (period === 'week') return 'Last 7 days';
  if (period === 'season') { const s = season(now); return `${s.name} · ${s.daysLeft}d ${s.hoursLeft}h left`; }
  return 'Lifetime XP · separate from seasons';
}

export function Board({ me, board, period, setPeriod, scope, setScope, onShare, note, showMine }: {
  me: string; board: BoardState; period: Period; setPeriod: (p: Period) => void; scope: Scope; setScope: (s: Scope) => void;
  /** Inline share button (the Leaderboard screen puts it in the top bar instead). */
  onShare?: () => void; note?: string | null;
  /** Show "your position" inside the board (the Leaderboard screen pins it to the bottom instead). */
  showMine?: boolean;
}) {
  const [how, setHow] = useState(false);
  const sz = season();
  const league = useLoad(() => fetchMyLeague(me), [me]);
  const seasonPlace = useLoad(() => fetchMyPlace('league', 'season'), [me]);
  const guilds = useLoad(() => (scope === 'guilds' ? fetchGuildBoard() : Promise.resolve([])), [scope]);
  const l = leagueById(league.data);
  const next = LEAGUES[LEAGUES.findIndex((x) => x.id === l.id) + 1];
  const players = seasonPlace.data?.players ?? 0;
  const zone = Math.max(1, Math.ceil(players * 0.2));
  const rows = board.data?.rows ?? [];
  const mine = board.data?.mine ?? null;

  return (
    <>
      <Segmented items={PERIODS} value={period} onChange={setPeriod} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {SCOPES.map((x) => (
          <Pressable key={x.id} accessibilityRole="tab" accessibilityState={{ selected: scope === x.id }} onPress={() => { tap(); setScope(x.id); }}
            style={{ minHeight: 34, paddingVertical: 6, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center', borderWidth: 1, borderColor: scope === x.id ? colors.accent : colors.borderSubtle, backgroundColor: scope === x.id ? colors.bgSurface : 'transparent' }}>
            <Txt v="bodyS" numberOfLines={1} maxFontSizeMultiplier={1.15} color={scope === x.id ? colors.textPrimary : colors.textSecondary}>{x.label}</Txt>
          </Pressable>
        ))}
      </ScrollView>

      {scope !== 'guilds' && (
        <Row between style={{ minHeight: 34 }}>
          <Row gap={6} style={{ flexShrink: 1 }}>
            <Icon name="clock" size={13} color={colors.textTertiary} />
            <Txt v="caption" color={colors.textTertiary} numberOfLines={1} style={{ flexShrink: 1 }}>{periodCaption(period)}</Txt>
            {board.loading && board.data && <ActivityIndicator size="small" color={colors.textTertiary} accessibilityLabel="Refreshing" />}
          </Row>
          {onShare && <IconButton icon="share" label="Share your ranking" size={34} onPress={onShare} />}
        </Row>
      )}
      {note ? <Txt v="caption" color={colors.textSecondary} center>{note}</Txt> : null}

      {scope === 'guilds' ? (
        guilds.loading ? <Loading /> : guilds.error ? <BoardError error={guilds.error} onRetry={guilds.reload} /> : !guilds.data?.length ? (
          <Card style={{ alignItems: 'center', gap: 8 }}><Txt v="headingS">No guilds yet</Txt><Txt v="bodyS" color={colors.textSecondary} center>Found one and climb together.</Txt></Card>
        ) : (
          <View style={{ gap: 8 }}>
            {guilds.data.map((g) => (
              <Pressable key={g.guild_id} onPress={() => router.push(`/guild/${g.guild_id}` as never)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: g.place <= 3 ? 1.5 : 1, borderColor: g.place <= 3 ? MEDALS[g.place - 1] : colors.glassBorder }, soft]}>
                <Txt v="hudM" color={g.place <= 3 ? MEDALS[g.place - 1] : colors.textTertiary} style={{ width: 28, textAlign: 'center' }}>{g.place}</Txt>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: tint(g.color, 0.14), alignItems: 'center', justifyContent: 'center' }}><Icon name={g.emblem as never} size={20} color={g.color} /></View>
                <View style={{ flex: 1, minWidth: 0 }}><Txt v="bodyMStrong" numberOfLines={1}>{g.name}</Txt><Txt v="caption" color={colors.textTertiary} numberOfLines={1}>Level {g.level} · {g.members} members</Txt></View>
                <XpTag xp={g.season_xp} />
              </Pressable>
            ))}
          </View>
        )
      ) : !board.data && board.loading ? <BoardSkeleton /> : board.error && !board.data ? <BoardError error={board.error} onRetry={board.reload} /> : rows.length === 0 ? (
        <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
          <Icon name="trophy" size={26} color={colors.textSecondary} />
          <Txt v="headingS" center>{period === 'today' ? 'No XP earned today yet' : 'No one here yet'}</Txt>
          <Txt v="bodyS" color={colors.textSecondary} center>{scope === 'friends' ? 'Add friends to compare your progress.' : `Finish a mission to be first on this board ${WHEN[period]}.`}</Txt>
        </Card>
      ) : (
        <>
          <View style={{ paddingTop: 4 }}><Podium rows={rows} me={me} /></View>
          {showMine && <YourPlace mine={mine} rows={rows} period={period} me={me} />}
          <View accessibilityRole="list" style={{ gap: 8 }}>{rows.map((r) => <LeaderRow key={r.user_id} r={r} me={me} />)}</View>
          {board.error && <Txt v="caption" color={colors.danger} center>Couldn’t refresh: {board.error}</Txt>}
        </>
      )}

      {/* League strip: where you stand this season, in one line */}
      <Pressable onPress={() => router.push('/leagues' as never)} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.xl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }, soft]}>
        <LeagueBadge id={l.id} size={36} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Row between><Txt v="bodyMStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{l.name} League</Txt><Txt v="caption" color={colors.textTertiary}>{sz.daysLeft}d {sz.hoursLeft}h left</Txt></Row>
          {seasonPlace.data && players >= 5 ? (
            <>
              <ProgressBar progress={Math.min(1, (players - seasonPlace.data.place + 1) / Math.max(1, players - zone + 1))} height={5} color={l.color} />
              <Txt v="caption" color={colors.textSecondary}>{seasonPlace.data.place <= zone ? `Promotion zone${next ? ` · ${next.name} next month` : ''}` : `${seasonPlace.data.place - zone} places from promotion`}</Txt>
            </>
          ) : <Txt v="caption" color={colors.textSecondary}>{seasonPlace.data ? `#${seasonPlace.data.place} of ${players} this month · zones start at 5 players` : 'Finish a mission to get placed'}</Txt>}
        </View>
        <Icon name="chevR" size={16} color={colors.textTertiary} />
      </Pressable>

      {/* How points are earned */}
      <Pressable onPress={() => { tap(); setHow(!how); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', paddingVertical: 8 }}>
        <Icon name="sparkles" size={14} color={colors.textSecondary} /><Txt v="bodyS" color={colors.textSecondary}>How ranking points work</Txt>
      </Pressable>
      {how && (
        <Card style={{ gap: 8 }}>
          {[
            'You earn XP only by completing real missions, workouts, reading, focus sessions and challenges.',
            'Each reward counts once, and at most 300 XP counts per day — steady days beat one big grind.',
            'Today, Week and Month only count XP earned in that window. All time is your lifetime total.',
            'Equal XP shares a place. Reflections and spiritual practice are private and never ranked.',
            'Leagues: you compete with players at your level. Each month the top 20% move up.',
            'Premium never buys XP, places or leagues.',
          ].map((t) => <Row key={t} gap={10} style={{ alignItems: 'flex-start' }}><Icon name="check" size={14} color={colors.textPrimary} /><Txt v="bodyS" style={{ flex: 1 }}>{t}</Txt></Row>)}
        </Card>
      )}
      <Row gap={10}>
        <Pressable onPress={() => router.push('/season' as never)} style={{ flex: 1, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}><Txt v="bodyS">Last season</Txt></Pressable>
        <Pressable onPress={() => router.push('/leagues' as never)} style={{ flex: 1, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}><Txt v="bodyS">All leagues</Txt></Pressable>
      </Row>
    </>
  );
}

function BoardError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 22 }}>
      <Icon name="refresh" size={22} color={colors.textSecondary} />
      <Txt v="headingS" center>Couldn’t load rankings</Txt>
      <Txt v="bodyS" color={colors.textSecondary} center numberOfLines={3}>{error}</Txt>
      <Button label="Try again" kind="secondary" onPress={onRetry} style={{ alignSelf: 'stretch' }} />
    </Card>
  );
}

/**
 * Your position on the current board: place, XP, and exactly how much XP passes the next player.
 * With no XP in this window it says so plainly — nothing is invented.
 */
export function YourPlace({ mine, rows, period, pinned, me }: { mine: MyPlace | null; rows: BoardRow[]; period: Period; pinned?: boolean; me?: string }) {
  const name = useApp((s) => s.profile.name) || 'You';
  let hint: string;
  if (!mine) hint = `No XP ${WHEN[period]} yet — finish any mission to get on the board.`;
  else if (mine.place === 1) hint = rows[1] ? `Leading by ${(mine.xp - rows[1].xp).toLocaleString('en-US')} XP` : 'You’re leading';
  else {
    const ahead = [...rows].reverse().find((r) => r.xp > mine.xp);
    hint = ahead
      ? mine.place > rows.length ? `${(ahead.xp - mine.xp + 1).toLocaleString('en-US')} XP to reach the top ${rows.length}` : `${(ahead.xp - mine.xp + 1).toLocaleString('en-US')} XP to pass ${ahead.name || 'the next player'}`
      : `Tied for #${mine.place}`;
  }
  return (
    <View accessibilityLabel={mine ? `Your position: ${mine.place} of ${mine.players}, ${mine.xp} XP. ${hint}` : hint}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.lg, borderWidth: 1.5, borderColor: tint(colors.steel, 0.7), backgroundColor: pinned ? colors.bgSurface : colors.accentSoft }, pinned ? soft : null]}>
      <View style={{ minWidth: 34, alignItems: 'center' }}>
        <Txt v="hudM" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{mine ? `#${mine.place}` : '—'}</Txt>
      </View>
      <PlayerAvatar name={name} size={38} ring={colors.steel} hideLevel userId={me} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v="bodyMStrong" numberOfLines={1}>{mine ? `You · of ${mine.players.toLocaleString('en-US')}` : 'Not ranked yet'}</Txt>
        <Txt v="caption" color={colors.textSecondary} numberOfLines={1}>{hint}</Txt>
      </View>
      <View style={{ alignItems: 'flex-end', minWidth: 52 }}>
        <Txt v="hudM" numberOfLines={1}>{(mine?.xp ?? 0).toLocaleString('en-US')}</Txt>
        <Txt v="caption" color={colors.textTertiary} style={{ fontSize: 10, letterSpacing: 0.8 }}>XP</Txt>
      </View>
    </View>
  );
}

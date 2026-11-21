import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Loading, MEDALS, PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { prettyDate } from '@/lib/dates';
import { fetchEventBoard, fetchEvents, joinEvent, myEvents, useLoad } from '@/lib/social';
import { colors } from '@/theme';

/** One community event: rules, dates, participants, leaderboard, reward and Join. */
export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <TopBar title="Event" />
      <SignedIn>{(me) => <Detail id={id!} me={me} />}</SignedIn>
    </Screen>
  );
}

function Detail({ id, me }: { id: string; me: string }) {
  const all = useLoad(fetchEvents, []);
  const board = useLoad(() => fetchEventBoard(id), [id]);
  const mine = useLoad(() => myEvents(me), [me]);
  if (all.loading) return <Loading />;
  const ev = all.data?.events.find((e) => e.id === id);
  if (!ev) return <Loading error={all.error ?? 'Event not found'} />;
  const joined = (mine.data ?? []).includes(id);
  const today = new Date().toISOString().slice(0, 10);
  const over = today > ev.ends;
  const rows = board.data ?? [];
  const guilds = ev.kind === 'guild' ? Object.values(rows.reduce<Record<string, { guild: string; xp: number; n: number }>>((a, r) => { if (r.guild_id) { a[r.guild_id] = a[r.guild_id] ?? { guild: r.guild_id, xp: 0, n: 0 }; a[r.guild_id].xp += r.xp; a[r.guild_id].n++; } return a; }, {})).sort((a, b) => b.xp - a.xp) : [];
  const me_ = rows.find((r) => r.user_id === me);

  return (
    <>
      <Txt v="hudS" color={colors.accentLight}>{today < ev.starts ? 'UPCOMING' : over ? 'FINISHED' : 'LIVE NOW'}{ev.kind === 'guild' ? ' · GUILD VS GUILD' : ''}</Txt>
      <Txt v="poster">{ev.title.toUpperCase()}</Txt>
      <Txt v="bodyM" color={colors.textSecondary}>{ev.description}</Txt>
      <Row gap={10}>
        {[[prettyDate(ev.starts), 'Starts'], [prettyDate(ev.ends), 'Ends'], [String(all.data?.counts[id] ?? 0), 'Joined']].map(([v, k]) => <Card key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 12 }}><Txt v="bodyMStrong" center>{v}</Txt><Txt v="caption" color={colors.textTertiary}>{k}</Txt></Card>)}
      </Row>
      {!over && <Button label={joined ? 'Joined ✓ — leave event' : 'Join challenge'} kind={joined ? 'secondary' : 'primary'} onPress={async () => { await joinEvent(me, id, !joined); mine.reload(); all.reload(); board.reload(); }} />}
      {me_ && <Card accent={colors.accent}><Txt v="bodyMStrong">You: #{me_.place} · {me_.xp.toLocaleString('en-US')} XP</Txt></Card>}

      <SectionHeader title="Rules" />
      <Card style={{ gap: 8 }}>{ev.rules.map((r) => <Row key={r} gap={10}><Icon name="check" size={14} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>{r}</Txt></Row>)}</Card>
      {ev.reward ? <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="crown" size={18} color={colors.accentLight} /><Txt v="bodyM">Reward: {ev.reward}</Txt></Card> : null}

      {ev.kind === 'guild' && guilds.length > 0 && (
        <>
          <SectionHeader title="Team standings" />
          {guilds.map((g, i) => <Card key={g.guild} onPress={() => router.push(`/guild/${g.guild}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Txt v="hudM" color={i < 3 ? MEDALS[i] : colors.textSecondary}>{i + 1}</Txt><Txt v="bodyMStrong" style={{ flex: 1 }}>{g.n} member{g.n > 1 ? 's' : ''}</Txt><Txt v="hudS">{g.xp.toLocaleString('en-US')}</Txt></Card>)}
        </>
      )}
      <SectionHeader title="Leaderboard" />
      {board.loading ? <Loading /> : rows.length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>No one has joined yet.</Txt> : (
        <View style={{ gap: 8 }}>
          {rows.slice(0, 30).map((r) => (
            <Card key={r.user_id} onPress={() => router.push(`/player/${r.user_id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
              <Txt v="hudM" color={r.place <= 3 ? MEDALS[r.place - 1] : colors.textSecondary} style={{ width: 24, textAlign: 'center' }}>{r.place}</Txt>
              <PlayerAvatar name={r.name} size={32} />
              <Txt v="bodyMStrong" style={{ flex: 1 }}>{r.user_id === me ? 'You' : r.name || 'Player'}</Txt>
              <Txt v="hudS">{r.xp.toLocaleString('en-US')}</Txt>
            </Card>
          ))}
        </View>
      )}
    </>
  );
}

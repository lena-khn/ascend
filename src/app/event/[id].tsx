import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Loading, MEDALS, PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { prettyDate } from '@/lib/dates';
import { claimEventBadge, fetchEventBoard, fetchEventProgress, fetchEvents, fetchFriends, inviteToEvent, joinEvent, useLoad } from '@/lib/social';
import { colors, radius } from '@/theme';

/** One challenge: goal, dates, your live progress, leaderboard, discussion, invites and badge. */
export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <TopBar title="Challenge" />
      <SignedIn>{(me) => <Detail id={id!} me={me} />}</SignedIn>
    </Screen>
  );
}

function Detail({ id, me }: { id: string; me: string }) {
  const all = useLoad(fetchEvents, []);
  const board = useLoad(() => fetchEventBoard(id), [id]);
  const prog = useLoad(() => fetchEventProgress(id), [id]);
  const friends = useLoad(fetchFriends, [me]);
  const [inviting, setInviting] = useState(false);
  const [invited, setInvited] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);

  // Progress and standings come from verified XP; refresh while the screen is open.
  useEffect(() => { const t = setInterval(() => { board.reload(); prog.reload(); }, 30_000); return () => clearInterval(t); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (all.loading) return <Loading />;
  const ev = all.data?.events.find((e) => e.id === id);
  if (!ev) return <Loading error={all.error ?? 'Challenge not found'} />;
  const p = prog.data;
  const joined = !!p?.joined;
  const today = new Date().toISOString().slice(0, 10);
  const over = today > ev.ends;
  const upcoming = today < ev.starts;
  const rows = board.data ?? [];
  const guilds = ev.kind === 'guild' ? Object.values(rows.reduce<Record<string, { guild: string; xp: number; n: number }>>((a, r) => { if (r.guild_id) { a[r.guild_id] = a[r.guild_id] ?? { guild: r.guild_id, xp: 0, n: 0 }; a[r.guild_id].xp += r.xp; a[r.guild_id].n++; } return a; }, {})).sort((a, b) => b.xp - a.xp) : [];
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { setNote(null); await fn(); if (ok) setNote(ok); all.reload(); board.reload(); prog.reload(); } catch (e) { setNote((e as Error).message); } };

  return (
    <>
      <Txt v="hudS" color={colors.accentLight}>{upcoming ? 'UPCOMING' : over ? 'FINISHED' : 'LIVE NOW'}{ev.kind === 'guild' ? ' · GUILD VS GUILD' : ''}</Txt>
      <Txt v="poster">{ev.title}</Txt>
      <Txt v="bodyM" color={colors.textSecondary}>{ev.description}</Txt>
      <Row gap={10}>
        {[[prettyDate(ev.starts), 'Starts'], [prettyDate(ev.ends), 'Ends'], [String(all.data?.counts[id] ?? 0), 'Joined']].map(([v, k]) => <Card key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 12 }}><Txt v="bodyMStrong" center>{v}</Txt><Txt v="caption" color={colors.textTertiary}>{k}</Txt></Card>)}
      </Row>

      {joined && p && (
        <Card accent={colors.accent} style={{ gap: 10 }}>
          <Row between><Txt v="headingS">Your progress</Txt>{p.place ? <Txt v="hudS">#{p.place} · {p.xp.toLocaleString('en-US')} XP</Txt> : null}</Row>
          {p.required_days > 0 ? (
            <>
              <ProgressBar progress={Math.min(1, p.active_days / p.required_days)} height={8} />
              <Txt v="bodyS" color={colors.textSecondary}>{p.active_days} of {p.required_days} active days needed · day {Math.min(p.elapsed_days, p.total_days)} of {p.total_days}</Txt>
            </>
          ) : <Txt v="bodyS" color={colors.textSecondary}>Team challenge — every member’s capped XP counts.</Txt>}
          {p.completed && !p.badge_awarded && <Button label="Claim your badge" icon="crown" onPress={() => run(() => claimEventBadge(id), `Badge earned: ${ev.reward}`)} />}
          {p.badge_awarded && <Row gap={8}><Icon name="crown" size={16} color={colors.accentLight} /><Txt v="bodyMStrong">Completed · {ev.reward}</Txt></Row>}
        </Card>
      )}
      {!over && <Button label={joined ? 'Leave challenge' : 'Join challenge'} kind={joined ? 'ghost' : 'primary'} onPress={() => run(() => joinEvent(me, id, !joined))} />}
      {joined && (
        <Row gap={8}>
          <Button label="Discussion" icon="message" kind="secondary" style={{ flex: 1 }} onPress={() => router.push(`/server/${id}?event=${encodeURIComponent(ev.title)}` as never)} />
          {!over && <Button label="Invite friends" icon="users" kind="secondary" style={{ flex: 1 }} onPress={() => setInviting(!inviting)} />}
        </Row>
      )}
      {inviting && (
        <View style={{ gap: 6 }}>
          {(friends.data ?? []).filter((f) => f.status === 'accepted').map((f) => (
            <Pressable key={f.id} disabled={invited.includes(f.id)} onPress={() => run(async () => { await inviteToEvent(id, f.id); setInvited((x) => [...x, f.id]); })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
              <PlayerAvatar name={f.name} crest={f.crest} size={30} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{f.name}</Txt><Txt v="caption" color={colors.textTertiary}>{invited.includes(f.id) ? 'Invited' : 'Invite'}</Txt>
            </Pressable>
          ))}
          {!(friends.data ?? []).some((f) => f.status === 'accepted') && <Txt v="bodyS" color={colors.textTertiary}>Add friends to invite them.</Txt>}
        </View>
      )}
      {note && <Txt v="bodyS" color={colors.textSecondary} center>{note}</Txt>}

      <SectionHeader title="How it works" />
      <Card style={{ gap: 8 }}>
        {ev.required_days > 0 && <Row gap={10}><Icon name="target" size={14} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>Complete: be active on {ev.required_days} days. A day counts when you earn XP from a qualifying mission.</Txt></Row>}
        {ev.rules.map((r) => <Row key={r} gap={10}><Icon name="check" size={14} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>{r}</Txt></Row>)}
        <Row gap={10}><Icon name="shield" size={14} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>Only server-verified XP counts, with the normal daily cap. Premium gives no advantage.</Txt></Row>
      </Card>
      {ev.reward ? <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="crown" size={18} color={colors.accentLight} /><Txt v="bodyM">Reward: {ev.reward}</Txt></Card> : null}

      {ev.kind === 'guild' && guilds.length > 0 && (
        <>
          <SectionHeader title="Team standings" />
          {guilds.map((g, i) => <Card key={g.guild} onPress={() => router.push(`/guild/${g.guild}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Txt v="hudM" color={i < 3 ? MEDALS[i] : colors.textSecondary}>{i + 1}</Txt><Txt v="bodyMStrong" style={{ flex: 1 }}>{g.n} member{g.n > 1 ? 's' : ''}</Txt><Txt v="hudS">{g.xp.toLocaleString('en-US')}</Txt></Card>)}
        </>
      )}
      <SectionHeader title={`Participants · ${rows[0]?.participants ?? all.data?.counts[id] ?? 0}`} />
      {board.loading ? <Loading /> : rows.length === 0 ? <Txt v="bodyS" color={colors.textTertiary}>No one has joined yet. Start it off.</Txt> : (
        <View style={{ gap: 8 }}>
          {rows.slice(0, 50).map((r) => (
            <Card key={r.user_id} onPress={() => router.push(`/player/${r.user_id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderColor: r.user_id === me ? colors.accent : colors.glassBorder }}>
              <Txt v="hudM" color={r.place <= 3 ? MEDALS[r.place - 1] : colors.textSecondary} style={{ width: 24, textAlign: 'center' }}>{r.place}</Txt>
              <PlayerAvatar name={r.name} size={32} userId={r.user_id} />
              <Txt v="bodyMStrong" style={{ flex: 1 }}>{r.user_id === me ? 'You' : r.name || 'Player'}</Txt>
              <Txt v="hudS">{r.xp.toLocaleString('en-US')}</Txt>
            </Card>
          ))}
        </View>
      )}
    </>
  );
}

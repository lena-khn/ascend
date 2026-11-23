import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Loading, PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, Input, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { addGuildGoal, fetchGuild, fetchGuildBoard, fetchGuildRequests, joinGuild, leaveGuild, requestGuild, respondGuildRequest, useLoad } from '@/lib/social';
import { colors, radius, tint } from '@/theme';

/** A guild: emblem, level, rank, members, group goals and the guild chat. */
export default function GuildScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <TopBar title="Guild" />
      <SignedIn>{(me) => <Guild id={id!} me={me} />}</SignedIn>
    </Screen>
  );
}

function Guild({ id, me }: { id: string; me: string }) {
  const g = useLoad(() => fetchGuild(id), [id]);
  const board = useLoad(fetchGuildBoard, []);
  const [goal, setGoal] = useState('');
  const [target, setTarget] = useState('5000');
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const requests = useLoad(() => fetchGuildRequests(id).catch(() => []), [id]);
  if (g.loading) return <Loading />;
  if (g.error || !g.data) return <Loading error={g.error ?? 'Guild not found'} />;
  const { guild, members, goals } = g.data;
  const row = board.data?.find((x) => x.guild_id === id);
  const myRole = members.find((m) => m.user_id === me)?.role;
  const isMember = !!myRole;
  const officer = myRole === 'leader' || myRole === 'officer';
  const seasonXp = row?.season_xp ?? 0;
  const run = async (fn: () => Promise<unknown>) => { try { setErr(null); await fn(); g.reload(); board.reload(); } catch (e) { setErr((e as Error).message); } };

  return (
    <>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <View style={{ width: 92, height: 92, borderRadius: 30, backgroundColor: tint(guild.color, 0.2), borderWidth: 2, borderColor: guild.color, alignItems: 'center', justifyContent: 'center' }}><Icon name={guild.emblem as never} size={44} color={guild.color} /></View>
        <Txt v="poster" center>{guild.name}</Txt>
        <Txt v="hudS" color={colors.textSecondary}>{row ? `LEVEL ${row.level} · #${row.place} THIS SEASON` : 'NEW GUILD'} · {guild.open ? 'OPEN' : 'INVITE ONLY'}</Txt>
        {guild.description ? <Txt v="bodyM" color={colors.textSecondary} center>{guild.description}</Txt> : null}
      </View>
      <Row gap={10}>
        {[[String(members.length), 'Members'], [seasonXp.toLocaleString('en-US'), 'Season XP'], [row ? `#${row.place}` : '—', 'Rank']].map(([v, k]) => <Card key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 12 }}><Txt v="hudM">{v}</Txt><Txt v="caption" color={colors.textTertiary}>{k}</Txt></Card>)}
      </Row>
      {err && <Txt v="bodyS" color={colors.danger} center>{err}</Txt>}
      {isMember ? <Button label="Open guild chat" icon="message" onPress={() => router.push(`/server/${id}?guild=${encodeURIComponent(guild.name)}` as never)} />
        : guild.open ? <Button label="Join guild" onPress={() => run(() => joinGuild(id))} />
          : (
            <View style={{ gap: 8 }}>
              <Button label="Accept invite" onPress={() => run(() => joinGuild(id))} />
              <Button label={sent ? 'Request sent' : 'Request to join'} kind="secondary" disabled={sent} onPress={() => run(async () => { await requestGuild(id); setSent(true); })} />
            </View>
          )}
      {officer && (requests.data ?? []).length > 0 && (
        <>
          <SectionHeader title={`Join requests · ${requests.data!.length}`} />
          {requests.data!.map((r) => (
            <Card key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <PlayerAvatar name={r.name} size={32} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{r.name}</Txt>
              <Pressable onPress={() => run(async () => { await respondGuildRequest(id, r.user_id, true); requests.reload(); })} style={{ paddingHorizontal: 14, height: 32, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' }}><Txt v="bodyS" color={colors.textOnAccent}>Accept</Txt></Pressable>
              <Pressable accessibilityLabel="Decline" onPress={() => run(async () => { await respondGuildRequest(id, r.user_id, false); requests.reload(); })}><Icon name="x" size={18} color={colors.textTertiary} /></Pressable>
            </Card>
          ))}
        </>
      )}

      <SectionHeader title="Group missions" />
      {goals.length === 0 && <Txt v="bodyS" color={colors.textTertiary}>No group missions this season.</Txt>}
      {goals.map((x) => (
        <Card key={x.id}>
          <Row between><Txt v="headingS" style={{ flex: 1 }}>{x.title}</Txt><Txt v="hudS" color={colors.textSecondary}>{Math.min(seasonXp, x.target_xp).toLocaleString('en-US')}/{x.target_xp.toLocaleString('en-US')}</Txt></Row>
          <ProgressBar progress={seasonXp / x.target_xp} height={6} />
        </Card>
      ))}
      {officer && (
        <Card>
          <Input label="New group mission" value={goal} onChangeText={setGoal} placeholder="Earn 5,000 XP together this season" />
          <Input label="Target season XP" value={target} onChangeText={(t) => setTarget(t.replace(/\D/g, ''))} />
          <Button label="Add mission" kind="secondary" disabled={goal.trim().length < 3 || Number(target) < 100} onPress={() => run(async () => { if (!(await addGuildGoal(id, me, goal.trim(), Number(target)))) throw new Error('Could not add'); setGoal(''); })} />
        </Card>
      )}

      <SectionHeader title={`Members · ${members.length}/50`} />
      <View style={{ gap: 8 }}>
        {members.sort((a, b) => (a.role === 'leader' ? -1 : b.role === 'leader' ? 1 : 0)).map((m) => (
          <Pressable key={m.user_id} onPress={() => router.push(`/player/${m.user_id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
            <PlayerAvatar name={m.name} crest={m.crest} size={36} userId={m.user_id} />
            <Txt v="bodyMStrong" style={{ flex: 1 }}>{m.user_id === me ? 'You' : m.name}</Txt>
            {m.role !== 'member' && <Txt v="caption" color={colors.accentLight}>{m.role.toUpperCase()}</Txt>}
          </Pressable>
        ))}
      </View>
      {isMember && <Button label="Leave guild" kind="ghost" onPress={() => run(async () => { await leaveGuild(); router.replace('/guilds' as never); })} />}
    </>
  );
}

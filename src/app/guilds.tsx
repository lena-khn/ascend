import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Loading, MEDALS, SignedIn } from '@/components/social';
import { Button, Card, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { fetchGuildBoard, useLoad } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { colors, radius, tint } from '@/theme';

/** Guilds: your guild, the guild ranking and founding a new one. */
export default function Guilds() {
  return (
    <Screen>
      <TopBar title="Guilds" />
      <SignedIn>{(me) => <List me={me} />}</SignedIn>
    </Screen>
  );
}

function List({ me }: { me: string }) {
  const board = useLoad(fetchGuildBoard, []);
  const mine = useLoad(async () => { const { data } = await supabase!.from('guild_members').select('guild_id').eq('user_id', me).maybeSingle(); return (data?.guild_id as string | undefined) ?? null; }, [me]);
  const invites = useLoad(async () => { const { data } = await supabase!.from('guild_invites').select('guild_id, guilds(name)').eq('user_id', me); return (data ?? []) as unknown as { guild_id: string; guilds: { name: string } | null }[]; }, [me]);
  const my = board.data?.find((g) => g.guild_id === mine.data);
  return (
    <>
      <Txt v="bodyM" color={colors.textSecondary}>Join forces. A guild’s rank is its members’ capped seasonal XP, so every steady member matters more than one grinder.</Txt>
      {mine.data ? (
        <Card accent={colors.accent} onPress={() => router.push(`/guild/${mine.data}` as never)}>
          <Txt v="hudS" color={colors.accentLight}>YOUR GUILD</Txt>
          <Txt v="headingM">{my?.name ?? 'Open your guild'}</Txt>
          {my && <Txt v="bodyS" color={colors.textSecondary}>#{my.place} this season · level {my.level} · {my.members} members</Txt>}
        </Card>
      ) : (
        <Button label="Found a guild" icon="plus" onPress={() => router.push('/guild/new' as never)} />
      )}
      {(invites.data ?? []).map((i) => <Card key={i.guild_id} onPress={() => router.push(`/guild/${i.guild_id}` as never)}><Txt v="hudS" color={colors.accentLight}>INVITE</Txt><Txt v="headingS">{i.guilds?.name ?? 'A guild'} invited you</Txt></Card>)}
      <SectionHeader title="Guild ranking" />
      {board.loading ? <Loading /> : board.error ? <Loading error={board.error} /> : !board.data?.length ? <Card><Txt v="bodyS" color={colors.textSecondary}>No guilds yet — found the first one.</Txt></Card> : (
        <View style={{ gap: 8 }}>
          {board.data.map((g) => (
            <Pressable key={g.guild_id} onPress={() => router.push(`/guild/${g.guild_id}` as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: g.place <= 3 ? MEDALS[g.place - 1] : colors.glassBorder }}>
              <Txt v="hudM" color={g.place <= 3 ? MEDALS[g.place - 1] : colors.textSecondary} style={{ width: 28, textAlign: 'center' }}>{g.place}</Txt>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: tint(g.color, 0.2), alignItems: 'center', justifyContent: 'center' }}><Icon name={g.emblem as never} size={20} color={g.color} /></View>
              <View style={{ flex: 1 }}><Txt v="bodyMStrong">{g.name}</Txt><Row gap={6}><Txt v="caption" color={colors.textTertiary}>LV {g.level} · {g.members} members</Txt></Row></View>
              <Txt v="hudS">{g.season_xp.toLocaleString('en-US')}</Txt>
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
}

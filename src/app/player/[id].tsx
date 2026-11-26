import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Crest } from '@/components/character';
import { Icon, type IconName } from '@/components/icon';
import { LeagueBadge, Loading, PlayerAvatar, SignedIn } from '@/components/social';
import { Button, Card, Row, Screen, SectionHeader, tap, TopBar, Txt } from '@/components/ui';
import { pathById, type PathId } from '@/data/paths';
import { ReportSheet } from '@/components/chat-ui';
import { sendTo, startDirect } from '@/lib/chat';
import { addFriend, blockPlayer, fetchBadges, fetchPlayer, follow, inviteToGuild, isOnline, ago, leagueById, removeFriend, report, respondFriend, setPartner, useLoad } from '@/lib/social';
import { colors, radius } from '@/theme';

/** Another player's gaming profile and the social actions you can take. */
export default function Player() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Screen>
      <TopBar title="Player" />
      <SignedIn>{(me) => <Profile id={id!} me={me} />}</SignedIn>
    </Screen>
  );
}

function Profile({ id, me }: { id: string; me: string }) {
  const p = useLoad(() => fetchPlayer(id), [id]);
  const [note, setNote] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const badges = useLoad(() => fetchBadges(id), [id]);
  if (p.loading) return <Loading />;
  if (p.error) return <Loading error={p.error} />;
  if (!p.data) return <Card><Txt v="headingS">Profile not available</Txt><Txt v="bodyS" color={colors.textSecondary}>This player is private or not reachable.</Txt></Card>;
  const d = p.data;
  const self = d.id === me;
  const l = leagueById(d.league);
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); setNote(ok); p.reload(); } catch (e) { setNote((e as Error).message); } };
  // Their privacy setting can limit who may message them; say so plainly and what to do instead.
  const friendlyChatError = (m: string) => /only accepts messages from friends/i.test(m)
    ? `${d.name || 'This player'} only accepts messages from friends. Send a friend request; you can message once they accept.`
    : /not accept|nobody/i.test(m) ? `${d.name || 'This player'} isn’t accepting messages right now.` : m;
  const message = async () => { try { const c = await startDirect(d.id); router.push(`/dm/${c}` as never); } catch (e) { setNote(friendlyChatError((e as Error).message)); } };
  const challenge = async () => {
    try { const c = await sendTo(me, d.id, { t: 'challenge', b: 'I challenge you: most XP this week. Real missions only — may the most consistent player win.', d: { kind: 'week-xp' } }); router.push(`/dm/${c}` as never); } catch (e) { setNote(friendlyChatError((e as Error).message)); }
  };

  const actions: { icon: IconName; label: string; onPress: () => void; primary?: boolean }[] = self ? [] : [
    d.friend_status === 'friends' ? { icon: 'check', label: 'Friends', onPress: () => {} }
      : d.friend_status === 'received' ? { icon: 'plus', label: 'Accept', primary: true, onPress: () => run(() => respondFriend(d.id, true), 'You are now friends.') }
        : d.friend_status === 'sent' ? { icon: 'clock', label: 'Requested', onPress: () => {} }
          : { icon: 'plus', label: 'Add friend', primary: true, onPress: () => run(() => addFriend(d.id), 'Friend request sent.') },
    { icon: 'message', label: 'Message', onPress: message },
    { icon: d.following ? 'check' : 'eye', label: d.following ? 'Following' : 'Follow', onPress: () => run(() => follow(me, d.id, !d.following), d.following ? 'Unfollowed.' : 'Following.') },
    { icon: 'swords', label: 'Challenge', onPress: challenge },
  ];

  return (
    <>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <View>
          <Crest stage={d.crest.rank ?? 0} size={120} frame={d.crest.frame} effect={0.6} />
          <View style={{ position: 'absolute', right: -6, bottom: -6 }}><PlayerAvatar name={d.name || 'P'} size={48} hideLevel userId={d.id} /></View>
        </View>
        <Row gap={8}><Txt v="poster">{(d.name || 'Player')}</Txt>{isOnline(d.last_active) && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#3DDC97' }} />}</Row>
        {d.username && <Txt v="bodyS" color={colors.textTertiary}>@{d.username}{d.country ? ` · ${d.country}` : ''}</Txt>}
        <Txt v="hudS" color={colors.accentLight}>{[d.crest.rankName, d.crest.title].filter(Boolean).join(' · ').toUpperCase()}</Txt>
        {(d.crest.streak ?? 0) > 0 && (
          <Row gap={6}>
            <Icon name="flame" size={14} color={colors.textPrimary} filled />
            <Txt v="bodyMStrong">{d.crest.streak}-day streak</Txt>
            {(d.crest.streak ?? 0) >= 30 && <Txt v="caption" color={colors.textTertiary}>· {(d.crest.streak ?? 0) >= 90 ? '90+' : (d.crest.streak ?? 0) >= 60 ? '60+' : '30+'} club</Txt>}
          </Row>
        )}
        {d.bio ? <Txt v="bodyM" color={colors.textSecondary} center>{d.bio}</Txt> : null}
        {!isOnline(d.last_active) && d.last_active && <Txt v="caption" color={colors.textTertiary}>Active {ago(d.last_active)} ago</Txt>}
      </View>

      <Row gap={10}>
        {[[d.crest.level ? `LV ${d.crest.level}` : '—', 'Level'], [String(d.crest.achievements ?? '—'), 'Achievements'], [d.season_xp != null ? d.season_xp.toLocaleString('en-US') : '—', 'Season XP']].map(([v, k]) => (
          <Card key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 12 }}><Txt v="hudM">{v}</Txt><Txt v="caption" color={colors.textTertiary}>{k}</Txt></Card>
        ))}
      </Row>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <LeagueBadge id={l.id} size={36} />
        <View style={{ flex: 1 }}><Txt v="headingS">{l.name} League</Txt><Txt v="bodyS" color={colors.textTertiary}>{d.guild_name ? `Guild: ${d.guild_name}` : 'No guild yet'}</Txt></View>
        {d.guild_id && <Pressable onPress={() => router.push(`/guild/${d.guild_id}` as never)}><Icon name="chevR" size={16} color={colors.textTertiary} /></Pressable>}
      </Card>

      {actions.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {actions.map((a) => (
            <Pressable key={a.label} onPress={() => { tap(); a.onPress(); }} style={{ flexGrow: 1, flexBasis: '45%', height: 46, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: a.primary ? colors.accent : colors.glassCard, borderWidth: 1, borderColor: a.primary ? colors.accent : colors.glassBorder }}>
              <Icon name={a.icon} size={16} color={a.primary ? colors.textOnAccent : colors.textPrimary} />
              <Txt v="bodyMStrong" color={a.primary ? colors.textOnAccent : colors.textPrimary}>{a.label}</Txt>
            </Pressable>
          ))}
        </View>
      )}
      {note && <Txt v="bodyS" color={colors.textSecondary} center>{note}</Txt>}

      {(d.crest.paths?.length ?? 0) > 0 && (
        <>
          <SectionHeader title="Skill development" />
          <Card style={{ gap: 10 }}>
            {d.crest.paths!.map((x) => <Row key={x.id} between><Row gap={8}><Icon name={pathById(x.id as PathId)?.icon ?? 'star'} size={16} color={colors.accentLight} /><Txt v="bodyM">{pathById(x.id as PathId)?.name ?? x.id}</Txt></Row><Txt v="hudS">LV {x.level}</Txt></Row>)}
          </Card>
        </>
      )}
      {(badges.data ?? []).length > 0 && (
        <>
          <SectionHeader title="Challenge badges" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {badges.data!.map((b) => <Card key={b.event_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 }}><Icon name="crown" size={14} color={colors.accentLight} /><Txt v="bodyS">{b.title}</Txt></Card>)}
          </View>
        </>
      )}
      {d.crest.challenge && <Card><Txt v="hudS" color={colors.accentLight}>CURRENT CHALLENGE</Txt><Txt v="headingS">{d.crest.challenge}</Txt></Card>}

      {!self && (
        <>
          <Pressable onPress={() => setMenu(!menu)} style={{ alignSelf: 'center', padding: 8 }}><Txt v="bodyS" color={colors.textTertiary}>{menu ? 'Hide options' : 'More options'}</Txt></Pressable>
          {menu && (
            <View style={{ gap: 8 }}>
              {d.is_friend && <Button label={d.partner ? 'Stop being accountability partners' : 'Become accountability partners'} kind="secondary" onPress={() => run(() => setPartner(d.id, !d.partner), d.partner ? 'Partnership ended.' : 'You are now accountability partners.')} />}
              <Button label="Invite to my guild" kind="secondary" onPress={() => run(() => inviteToGuild(d.id), 'Guild invite sent.')} />
              {(d.is_friend || d.friend_status === 'sent') && <Button label={d.is_friend ? 'Remove friend' : 'Cancel friend request'} kind="ghost" onPress={() => run(() => removeFriend(d.id), 'Removed.')} />}
              <Button label="Report player" kind="ghost" onPress={() => setReporting(true)} />
              <Button label="Block player" kind="ghost" onPress={() => run(async () => { await blockPlayer(d.id); router.back(); }, 'Blocked.')} />
            </View>
          )}
        </>
      )}
      <ReportSheet visible={reporting} onClose={() => setReporting(false)} onSubmit={(reason) => report('user', null, d.id, reason) as Promise<void>} />
    </>
  );
}

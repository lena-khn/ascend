import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Crest } from '@/components/character';
import { Icon, type IconName } from '@/components/icon';
import { LeagueBadge, Loading, PlayerAvatar, SignedIn } from '@/components/social';
import { PANEL } from '@/components/player-portrait';
import { Button, Card, Eyebrow, Orb, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { pathById, type PathId } from '@/data/paths';
import { ReportSheet } from '@/components/chat-ui';
import { sendTo, startDirect } from '@/lib/chat';
import { addFriend, blockPlayer, fetchBadges, fetchPlayer, follow, inviteToGuild, isOnline, ago, leagueById, removeFriend, report, respondFriend, setPartner, useLoad } from '@/lib/social';
import { colors, radius } from '@/theme';

type Action = { icon: IconName; label: string; onPress: () => void };
const chip = { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 38, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle } as const;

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

  // One clear primary action: message a friend, otherwise add (or accept) them. The rest are secondary.
  const friendAction: Action = d.friend_status === 'friends' ? { icon: 'check', label: 'Friends', onPress: () => setMenu(true) }
    : d.friend_status === 'received' ? { icon: 'plus', label: 'Accept request', onPress: () => run(() => respondFriend(d.id, true), 'You are now friends.') }
      : d.friend_status === 'sent' ? { icon: 'clock', label: 'Requested', onPress: () => {} }
        : { icon: 'plus', label: 'Add friend', onPress: () => run(() => addFriend(d.id), 'Friend request sent.') };
  const messageAction: Action = { icon: 'message', label: 'Message', onPress: message };
  const [primary, second] = d.friend_status === 'friends' || d.friend_status === 'sent' ? [messageAction, friendAction] : [friendAction, messageAction];
  const more: Action[] = [
    { icon: d.following ? 'check' : 'eye', label: d.following ? 'Following' : 'Follow', onPress: () => run(() => follow(me, d.id, !d.following), d.following ? 'Unfollowed.' : 'Following.') },
    { icon: 'swords', label: 'Challenge', onPress: challenge },
  ];
  const online = isOnline(d.last_active);
  const streak = d.crest.streak ?? 0;

  return (
    <>
      {/* Hero: who they are, lit like the rest of ASCEND. */}
      <View style={{ borderRadius: radius.xxl, overflow: 'hidden', backgroundColor: PANEL, borderWidth: 1, borderColor: colors.borderSubtle }}>
        <Orb size={420} color={colors.steel} opacity={0.14} style={{ right: -170, top: -190 }} />
        <View style={{ padding: 18, gap: 14 }}>
          <Row gap={16} style={{ alignItems: 'flex-start' }}>
            <PlayerAvatar name={d.name || 'P'} crest={d.crest} size={84} ring={d.crest.frame ?? colors.steel} active={d.last_active} userId={d.id} />
            <View style={{ flex: 1, minWidth: 0, gap: 4, paddingTop: 2 }}>
              <Row gap={6}><Crest stage={d.crest.rank ?? 0} size={18} frame={colors.steel} /><Eyebrow rule={false} text={[d.crest.rankName, d.crest.title].filter(Boolean).join(' · ') || 'Player'} style={{ flexShrink: 1 }} /></Row>
              <Txt v="displayM" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{d.name || 'Player'}</Txt>
              <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{[d.username ? `@${d.username}` : null, d.country, online ? 'Online now' : d.last_active ? `Active ${ago(d.last_active)} ago` : null].filter(Boolean).join(' · ')}</Txt>
              {streak > 0 && (
                <Row gap={6} style={{ marginTop: 2 }}>
                  <Icon name="flame" size={13} color={colors.steel} filled />
                  <Txt v="bodyMStrong">{streak}-day streak</Txt>
                  {streak >= 30 && <Txt v="caption" color={colors.textTertiary}>· {streak >= 90 ? '90+' : streak >= 60 ? '60+' : '30+'} club</Txt>}
                </Row>
              )}
            </View>
          </Row>
          {d.bio ? <Txt v="bodyM" color={colors.textSecondary}>{d.bio}</Txt> : null}
        </View>
        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: colors.borderSubtle, backgroundColor: 'rgba(14,16,20,0.9)' }}>
          {[[d.crest.level ? String(d.crest.level) : '—', 'Level'], [String(d.crest.achievements ?? '—'), 'Achievements'], [d.season_xp != null ? d.season_xp.toLocaleString('en-US') : '—', 'Season XP']].map(([v, k], i) => (
            <View key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderLeftWidth: i ? 1 : 0, borderColor: colors.borderSubtle }}>
              <Txt v="hudM">{v}</Txt><Txt v="caption" color={colors.textTertiary}>{k}</Txt>
            </View>
          ))}
        </View>
      </View>

      {!self && (
        <View style={{ gap: 10 }}>
          <Row gap={10}>
            <Button label={primary.label} icon={primary.icon} onPress={primary.onPress} style={{ flex: 1 }} />
            <Button label={second.label} icon={second.icon} kind="secondary" onPress={second.onPress} style={{ flex: 1 }} />
          </Row>
          <Row gap={10}>
            {more.map((a) => <Button key={a.label} label={a.label} icon={a.icon} kind="secondary" onPress={a.onPress} style={{ flex: 1, height: 44 }} />)}
          </Row>
        </View>
      )}
      {note && <Txt v="bodyS" color={colors.textSecondary} center>{note}</Txt>}

      <Pressable accessibilityRole={d.guild_id ? 'button' : undefined} disabled={!d.guild_id} onPress={() => router.push(`/guild/${d.guild_id}` as never)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.xl, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.borderSubtle }}>
        <LeagueBadge id={l.id} size={32} />
        <View style={{ flex: 1 }}><Txt v="headingS">{l.name} League</Txt><Txt v="bodyS" color={colors.textTertiary}>{d.guild_name ? `Guild: ${d.guild_name}` : 'No guild yet'}</Txt></View>
        {d.guild_id && <Icon name="chevR" size={16} color={colors.textTertiary} />}
      </Pressable>

      {(d.crest.paths?.length ?? 0) > 0 && (
        <>
          <SectionHeader title="Skill development" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {d.crest.paths!.map((x) => (
              <View key={x.id} style={chip}>
                <Icon name={pathById(x.id as PathId)?.icon ?? 'star'} size={14} color={colors.steel} />
                <Txt v="bodyMStrong">{pathById(x.id as PathId)?.name ?? x.id}</Txt>
                <Txt v="hudS" color={colors.textTertiary}>LV {x.level}</Txt>
              </View>
            ))}
          </View>
        </>
      )}
      {(badges.data ?? []).length > 0 && (
        <>
          <SectionHeader title="Challenge badges" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {badges.data!.map((b) => <View key={b.event_id} style={chip}><Icon name="crown" size={14} color={colors.steel} /><Txt v="bodyMStrong">{b.title}</Txt></View>)}
          </View>
        </>
      )}
      {d.crest.challenge && <Card style={{ gap: 6 }}><Eyebrow text="Current challenge" /><Txt v="headingS">{d.crest.challenge}</Txt></Card>}

      {!self && (
        <>
          <Pressable accessibilityRole="button" onPress={() => setMenu(!menu)} style={{ alignSelf: 'center', padding: 8 }}><Txt v="bodyS" color={colors.textTertiary}>{menu ? 'Hide options' : 'More options'}</Txt></Pressable>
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

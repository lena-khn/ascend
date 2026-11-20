import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Avatar, LeaderRow, ProgressBar } from '@/components/rpg';
import { Button, Card, Chip, Input, Row, Screen, SectionHeader, tap, Txt } from '@/components/ui';
import { FEED, GROUPS } from '@/data/community';
import { LEADERS } from '@/data/content';
import { lastDays } from '@/lib/dates';
import { communityAccess, levelFromXp } from '@/lib/xp';
import { totalXp, useApp, type Post } from '@/store/app';
import { colors, radius } from '@/theme';

type Tab = 'feed' | 'groups' | 'ranks' | 'rooms';

export default function Community() {
  const s = useApp();
  const [tab, setTab] = useState<Tab>('feed');
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Post['kind']>('win');
  const [liked, setLiked] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const total = totalXp(s);
  const week = s.xp.filter((e) => lastDays(7).includes(e.date)).reduce((a, e) => a + e.amount, 0);
  const board = [...LEADERS.map((l) => ({ name: l.name, xp: Math.round(l.xp * 0.25), meta: `LV ${l.level} · ${l.streak}-day streak`, you: false })), { name: s.profile.name || 'You', xp: week, meta: `LV ${levelFromXp(total).level}`, you: true }].sort((a, b) => b.xp - a.xp);

  return (
    <Screen tabs>
      <Txt v="displayM">Community</Txt>
      <Txt v="bodyS" color={colors.textSecondary}>Everyone is building themselves. Nobody has to do it alone.</Txt>
      <Row gap={8}>
        {([['feed', 'Feed'], ['groups', 'Groups'], ['ranks', 'Rankings'], ['rooms', 'Rooms']] as const).map(([id, l]) => <Chip key={id} label={l} selected={tab === id} onPress={() => setTab(id)} />)}
      </Row>

      {tab === 'feed' && (
        <>
          <Card>
            <Input label="Share progress" value={text} onChangeText={setText} placeholder="Finished my workout, 12 pages read…" multiline />
            <Row gap={8} style={{ flexWrap: 'wrap' }}>{(['win', 'checkin', 'workout', 'study'] as const).map((k) => <Chip key={k} label={k === 'checkin' ? 'Check-in' : k[0].toUpperCase() + k.slice(1)} selected={kind === k} onPress={() => setKind(k)} />)}</Row>
            <Button label="Post" disabled={!text.trim()} onPress={() => { s.addPost(text.trim(), kind); setText(''); }} />
          </Card>
          {s.posts.map((p) => (
            <Card key={p.id}>
              <Row><Avatar name={s.profile.name || 'You'} size={36} highlight /><View style={{ flex: 1 }}><Txt v="bodyMStrong">{s.profile.name || 'You'}</Txt><Txt v="caption" color={colors.textTertiary}>{p.kind.toUpperCase()} · just now</Txt></View></Row>
              <Txt v="bodyM">{p.text}</Txt>
            </Card>
          ))}
          {FEED.filter((f) => !hidden.includes(f.from)).map((f) => (
            <Card key={f.id}>
              <Row>
                <Avatar name={f.from} size={36} />
                <View style={{ flex: 1 }}><Txt v="bodyMStrong">{f.from}</Txt><Txt v="caption" color={colors.textTertiary}>{f.kind.toUpperCase()} · {f.ago}</Txt></View>
                <Pressable hitSlop={8} accessibilityLabel={`Block or report ${f.from}`} onPress={() => setHidden([...hidden, f.from])}><Icon name="more" size={18} color={colors.textTertiary} /></Pressable>
              </Row>
              <Txt v="bodyM">{f.text}</Txt>
              <Row gap={16}>
                <Pressable onPress={() => { tap(); setLiked(liked.includes(f.id) ? liked.filter((x) => x !== f.id) : [...liked, f.id]); }}><Row gap={6}><Icon name="flame" size={16} color={liked.includes(f.id) ? colors.accentLight : colors.textTertiary} filled={liked.includes(f.id)} /><Txt v="bodyS" color={colors.textSecondary}>{f.reactions + (liked.includes(f.id) ? 1 : 0)}</Txt></Row></Pressable>
                <Row gap={6}><Icon name="message" size={16} color={colors.textTertiary} /><Txt v="bodyS" color={colors.textSecondary}>{f.comments}</Txt></Row>
              </Row>
            </Card>
          ))}
          {hidden.length > 0 && <Txt v="caption" color={colors.textTertiary} center>Hidden {hidden.join(', ')}. Reports go to moderators.</Txt>}
          <Txt v="caption" color={colors.textTertiary} center>Preview posts until your account syncs.</Txt>
        </>
      )}

      {tab === 'groups' && (
        <>
          <Txt v="bodyS" color={colors.textSecondary}>Small accountability groups of 5–8. Check in daily, see each other’s progress, keep each other going.</Txt>
          {GROUPS.map((g) => {
            const joined = s.groupIds.includes(g.id);
            return (
              <Card key={g.id} onPress={() => router.push(`/group/${g.id}` as never)} accent={joined ? colors.accent : undefined}>
                <Row between><Txt v="headingS">{g.name}</Txt><Txt v="hudS" color={colors.textSecondary}>{g.members}/8</Txt></Row>
                <Txt v="bodyS" color={colors.textSecondary}>{g.goal}</Txt>
                <Row between><Txt v="caption" color={colors.textTertiary}>{g.checkedIn} checked in today</Txt><Txt v="hudS" color={joined ? colors.accentLight : colors.textTertiary}>{joined ? 'JOINED' : 'OPEN'}</Txt></Row>
                <ProgressBar progress={g.checkedIn / g.members} height={4} />
              </Card>
            );
          })}
          <Button label="Create a private group" kind="secondary" icon="plus" onPress={() => router.push('/group/new' as never)} />
        </>
      )}

      {tab === 'ranks' && (
        <>
          <Card><Txt v="bodyS" color={colors.textSecondary}>Weekly XP, capped at 300 a day, so consistency wins — not time in the app. Never ranked by looks, religion or anything personal.</Txt></Card>
          {board.slice(0, 6).map((r, i) => <LeaderRow key={r.name} rank={i + 1} name={r.name} meta={r.meta} xp={r.xp} you={r.you} />)}
          <Button label="All leaderboards" kind="secondary" onPress={() => router.push('/leaderboard')} />
        </>
      )}

      {tab === 'rooms' && (
        <>
          <Txt v="bodyS" color={colors.textSecondary}>Each rank opens a new room. Beginner Camp is always open to everyone.</Txt>
          {communityAccess(total).map((c) => (
            <Pressable key={c.id} onPress={() => router.push(`/community/${c.id}`)} style={{ padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: c.unlocked ? colors.borderStrong : colors.borderSubtle, backgroundColor: colors.bgSurface, gap: 6, opacity: c.unlocked ? 1 : 0.7 }}>
              <Row between><Row gap={8}><Icon name={c.unlocked ? 'users' : 'lock'} size={16} color={c.color} /><Txt v="headingS">{c.name}</Txt></Row><Txt v="hudS" color={colors.textTertiary}>{c.unlocked ? `${c.members.toLocaleString('en-US')} MEMBERS` : `${c.min.toLocaleString('en-US')} XP`}</Txt></Row>
              {!c.unlocked && <ProgressBar progress={c.progress} height={4} color={c.color} />}
            </Pressable>
          ))}
        </>
      )}
      <SectionHeader title="" />
    </Screen>
  );
}

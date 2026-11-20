import { router } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Avatar, LevelBadge, ProgressBar, RankBadge } from '@/components/rpg';
import { Button, Card, Orb, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { levelFromXp, rankFromXp, RANKS } from '@/lib/xp';
import { consistency, streak, totalXp, useApp } from '@/store/app';
import { colors } from '@/theme';

export default function RankProfile() {
  const s = useApp();
  const total = totalXp(s);
  const r = rankFromXp(total);
  const l = levelFromXp(total);
  return (
    <Screen orbs={<Orb size={480} color={r.rank.color} opacity={0.28} style={{ left: -60, top: -140 }} />}>
      <TopBar title="Rank" />
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Avatar name={s.profile.name || 'You'} size={84} highlight />
        <Txt v="displayM">{s.profile.name || 'You'}</Txt>
        <Row gap={8}><RankBadge name={r.rank.name} /><LevelBadge level={l.level} size={44} /></Row>
      </View>
      <Card>
        <Row between><Txt v="headingS">{r.next ? `Next: ${r.next.name}` : 'Highest rank reached'}</Txt><Txt v="hudS" color={colors.textSecondary}>{r.next ? `${r.toNext.toLocaleString('en-US')} XP` : ''}</Txt></Row>
        <ProgressBar progress={r.progress} color={r.next?.color} />
        <Row between>
          <Txt v="bodyS" color={colors.textSecondary}>{streak(s)}-day streak</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Consistency {consistency(s)}</Txt>
        </Row>
      </Card>
      <SectionHeader title="The ladder" />
      <View style={{ gap: 8 }}>
        {RANKS.map((x, i) => {
          const reached = total >= x.min;
          return (
            <Card key={x.id} accent={i === r.index ? x.color : undefined} style={{ paddingVertical: 12 }}>
              <Row>
                <Icon name={reached ? 'check' : 'lock'} size={16} color={reached ? x.color : colors.textTertiary} />
                <View style={{ flex: 1 }}><RankBadge name={x.name} /></View>
                <Txt v="hudS" color={colors.textSecondary}>{x.min.toLocaleString('en-US')} XP</Txt>
              </Row>
            </Card>
          );
        })}
      </View>
      <Txt v="caption" color={colors.textTertiary} center>With the 300 XP daily cap, Legendary takes months of real consistency. It can’t be rushed or bought.</Txt>
      <Button label="See unlocked communities" kind="secondary" onPress={() => router.push('/communities')} />
    </Screen>
  );
}

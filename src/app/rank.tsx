import { router } from 'expo-router';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Avatar, LevelBadge, ProgressBar, RankBadge } from '@/components/rpg';
import { Button, Card, Orb, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { levelFromXp, RANKS } from '@/lib/xp';
import { consistency, rankOf, streak, totalXp, useApp } from '@/store/app';
import { colors } from '@/theme';

export default function RankProfile() {
  const s = useApp();
  const total = totalXp(s);
  const r = rankOf(s);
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
        <Row between><Txt v="headingS">{r.next ? `Next: ${r.next.name}` : 'Highest rank reached'}</Txt></Row>
        <ProgressBar progress={r.progress} color={r.next?.color} />
        {r.requirements.map((p) => (
          <Row key={p.label} gap={8}>
            <Icon name={p.have >= p.need ? 'check' : 'lock'} size={14} color={p.have >= p.need ? colors.accentLight : colors.textTertiary} />
            <Txt v="bodyS" style={{ flex: 1 }}>{p.label}</Txt>
            <Txt v="hudS" color={colors.textSecondary}>{p.have.toLocaleString('en-US')}/{p.need.toLocaleString('en-US')}</Txt>
          </Row>
        ))}
        <Row between>
          <Txt v="bodyS" color={colors.textSecondary}>{streak(s)}-day streak</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Consistency {consistency(s)}</Txt>
        </Row>
      </Card>
      <SectionHeader title="The ladder" />
      <View style={{ gap: 8 }}>
        {RANKS.map((x, i) => {
          const reached = i <= r.index;
          return (
            <Card key={x.id} accent={i === r.index ? x.color : undefined} style={{ paddingVertical: 12 }}>
              <Row>
                <Icon name={reached ? 'check' : 'lock'} size={16} color={reached ? x.color : colors.textTertiary} />
                <View style={{ flex: 1 }}><RankBadge name={x.name} /></View>
                <Txt v="hudS" color={colors.textSecondary}>{x.min.toLocaleString('en-US')} XP{x.achievements ? ` · ${x.achievements} ACH · ${x.streak}D` : ''}</Txt>
              </Row>
            </Card>
          );
        })}
      </View>
      <Txt v="caption" color={colors.textTertiary} center>Each rank needs XP, achievements and a best streak. With the 300 XP daily cap, Legendary takes months of real consistency. It can’t be rushed or bought.</Txt>
      <Button label="See unlocked communities" kind="secondary" onPress={() => router.push('/communities')} />
    </Screen>
  );
}

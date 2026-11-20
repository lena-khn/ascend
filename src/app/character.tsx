import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar, RankBadge } from '@/components/rpg';
import { Card, Emblem, Orb, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { RANKS, levelFromXp, rankFromXp } from '@/lib/xp';
import { statsOf, totalXp, useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

// Unlocks come with rank (earned, never bought). XP itself is never spent.
const UNLOCKS = [
  { name: 'Profile frame', rank: 'Beginner' }, { name: 'Title: “Rookie”', rank: 'Rookie' }, { name: 'Blue glow on your profile', rank: 'Grinder' },
  { name: 'Falcon crest badge', rank: 'Disciplined' }, { name: 'Elite profile theme', rank: 'Elite' }, { name: 'Master title', rank: 'Master' }, { name: 'Legend title', rank: 'Legendary' },
];

/** Level, rank, six stats and unlocks. */
export default function Stats() {
  const s = useApp();
  const total = totalXp(s);
  const lv = levelFromXp(total);
  const rk = rankFromXp(total);
  const stats = statsOf(s);
  return (
    <Screen orbs={<Orb size={460} color={colors.accent} opacity={0.3} style={{ left: -60, top: -120 }} />}>
      <TopBar title="Stats" />
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
        <Emblem size={84} />
        <Txt v="displayL" style={{ fontSize: 40, lineHeight: 46 }}>Level {lv.level}</Txt>
        <RankBadge name={rk.rank.name} />
      </View>
      <ProgressBar progress={lv.progress} height={12} />
      <Row between><Txt v="hudS" color={colors.textTertiary}>{lv.intoLevel}/{lv.levelSize} XP</Txt><Txt v="hudS" color={colors.textTertiary}>{rk.next ? `${rk.toNext.toLocaleString('en-US')} XP TO ${rk.next.name.toUpperCase()}` : 'MAX RANK'}</Txt></Row>

      <SectionHeader title="Stats" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
        {stats.map((st) => (
          <View key={st.id} style={{ width: '31.5%', paddingVertical: 14, borderRadius: radius.lg, alignItems: 'center', gap: 4, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: tint(st.color, 0.3) }}>
            <View style={{ width: 14, height: 14, borderWidth: 2, borderColor: st.color, borderRadius: 3, transform: [{ rotate: '45deg' }] }} />
            <Txt v="hudL">{st.value}</Txt>
            <Txt v="bodyS" color={st.color}>{st.name}</Txt>
          </View>
        ))}
      </View>
      <Txt v="caption" color={colors.textTertiary}>Stats grow with real actions in each area (1 point per 100 XP). Spiritual practice is private and never becomes a number.</Txt>

      <SectionHeader title="Unlocks" />
      <Card style={{ gap: 8 }}>
        {UNLOCKS.map((c) => {
          const got = total >= (RANKS.find((r) => r.name === c.rank)?.min ?? 0);
          return <Row key={c.name} gap={10}><Icon name={got ? 'check' : 'lock'} size={16} color={got ? colors.accentLight : colors.textTertiary} /><Txt v="bodyM" style={{ flex: 1 }} color={got ? colors.textPrimary : colors.textTertiary}>{c.name}</Txt><Txt v="hudS" color={colors.textTertiary}>{c.rank.toUpperCase()}</Txt></Row>;
        })}
        <Txt v="caption" color={colors.textTertiary}>Earned through rank only. Nothing here can be bought.</Txt>
      </Card>
    </Screen>
  );
}

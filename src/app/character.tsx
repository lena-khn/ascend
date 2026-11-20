import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';

import { HERO_IMAGES, HERO_STAGES, heroStage } from '@/components/hero';
import { Icon } from '@/components/icon';
import { ProgressBar, RankBadge } from '@/components/rpg';
import { Card, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { RANKS, levelFromXp, rankFromXp } from '@/lib/xp';
import { statsOf, totalXp, useApp } from '@/store/app';
import { colors, radius, tint } from '@/theme';

// Cosmetics unlock with rank (earned, never bought). XP itself is never spent.
const COSMETICS = [
  { name: 'Recruit frame', rank: 'Beginner' }, { name: 'Steel title: “Rookie”', rank: 'Rookie' }, { name: 'Blue aura', rank: 'Grinder' },
  { name: 'Vanguard form', rank: 'Grinder' }, { name: 'Falcon crest', rank: 'Disciplined' }, { name: 'Ascendant form', rank: 'Elite' }, { name: 'Wings of light', rank: 'Master' }, { name: 'Legend title', rank: 'Legendary' },
];

export default function Character() {
  const s = useApp();
  const total = totalXp(s);
  const lv = levelFromXp(total);
  const rk = rankFromXp(total);
  const hero = heroStage(total);
  const stats = statsOf(s);
  return (
    <Screen>
      <TopBar title="Character" />
      <View style={{ height: 360, marginHorizontal: -20 }}>
        <Image source={hero.image} contentFit="contain" style={{ width: '100%', height: '100%' }} />
        <LinearGradient colors={['transparent', colors.bgBase]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 }} />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: 4 }}>
          <Txt v="headingM" color={colors.textSecondary}>{hero.name} form</Txt>
          <Txt v="displayL" style={{ fontSize: 40, lineHeight: 46 }}>Level {lv.level}</Txt>
          <RankBadge name={rk.rank.name} />
        </View>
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

      <SectionHeader title="Evolution" />
      <Row gap={8}>
        {HERO_IMAGES.map((img, i) => (
          <View key={i} style={{ flex: 1, gap: 6, alignItems: 'center', opacity: i <= hero.stage ? 1 : 0.35 }}>
            <Image source={img} contentFit="cover" style={{ width: '100%', aspectRatio: 0.75, borderRadius: radius.md, borderWidth: i === hero.stage ? 1.5 : 0, borderColor: colors.accent }} />
            <Txt v="hudS" color={i <= hero.stage ? colors.textPrimary : colors.textTertiary}>{HERO_STAGES[i].toUpperCase()}</Txt>
            <Txt v="caption" color={colors.textTertiary}>{['Beginner', 'Grinder', 'Elite'][i]}+</Txt>
          </View>
        ))}
      </Row>

      <SectionHeader title="Unlocks" />
      <Card style={{ gap: 8 }}>
        {COSMETICS.map((c) => {
          const got = total >= (RANKS.find((r) => r.name === c.rank)?.min ?? 0);
          return <Row key={c.name} gap={10}><Icon name={got ? 'check' : 'lock'} size={16} color={got ? colors.accentLight : colors.textTertiary} /><Txt v="bodyM" style={{ flex: 1 }} color={got ? colors.textPrimary : colors.textTertiary}>{c.name}</Txt><Txt v="hudS" color={colors.textTertiary}>{c.rank.toUpperCase()}</Txt></Row>;
        })}
        <Txt v="caption" color={colors.textTertiary}>Earned through rank only. Nothing here can be bought.</Txt>
      </Card>
    </Screen>
  );
}

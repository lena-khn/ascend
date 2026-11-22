import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CategoryChart } from '@/components/category-chart';
import { CharacterCard } from '@/components/character';
import { Icon } from '@/components/icon';
import { ProgressBar, StatTile } from '@/components/rpg';
import { Card, Row, Screen, SectionHeader, tap, Txt } from '@/components/ui';
import { WeekBars } from '@/components/week-bars';
import { ACHIEVEMENTS } from '@/data/content';
import { pathStats } from '@/data/paths';
import { lastDays } from '@/lib/dates';
import { streak, useApp } from '@/store/app';
import { colors, pathColors, radius } from '@/theme';

/** Progress, simply: who you're becoming, this week, your skills, your achievements. */
export default function Progress() {
  const s = useApp();
  const [more, setMore] = useState(false);
  const week = lastDays(7);
  const weekXp = s.xp.filter((e) => week.includes(e.date)).reduce((a, e) => a + e.amount, 0);
  const weekMissions = Object.values(s.completions).reduce((a, l) => a + l.filter((d) => week.includes(d)).length, 0);
  const spiritual = s.profile.areas.includes('spiritual') || !!s.profile.faith;
  const paths = pathStats(s).filter((p) => !p.private || spiritual).sort((a, b) => b.xp - a.xp).slice(0, 4);
  const got = ACHIEVEMENTS.filter((a) => s.achievements[a.id]).sort((a, b) => s.achievements[b.id] - s.achievements[a.id]);

  return (
    <Screen tabs>
      <Txt v="displayM">Progress</Txt>
      <CharacterCard onPress={() => router.push('/character')} />

      <SectionHeader title="This week" />
      <Row gap={10}>
        <StatTile value={String(weekMissions)} label="Missions" icon="check" />
        <StatTile value={weekXp.toLocaleString('en-US')} label="XP" icon="bolt" />
        <StatTile value={String(streak(s))} label="Day streak" icon="flame" />
      </Row>
      <Card><WeekBars days={7} /></Card>

      <SectionHeader title="Skills" action="Skill tree" onAction={() => router.push('/tree' as never)} />
      <Card style={{ gap: 12 }}>
        {paths.map((p) => (
          <Pressable key={p.id} onPress={() => router.push(`/tree/${p.id}` as never)} style={{ gap: 6 }}>
            <Row between><Row gap={8}><Icon name={p.icon} size={16} color={pathColors[p.id]} /><Txt v="bodyMStrong">{p.name}</Txt></Row><Txt v="bodyS" color={colors.textSecondary}>Level {p.level}</Txt></Row>
            <ProgressBar progress={p.xp > 0 ? p.progress : 0} height={6} color={pathColors[p.id]} />
          </Pressable>
        ))}
      </Card>

      <SectionHeader title={`Achievements · ${got.length}`} action="All" onAction={() => router.push('/achievements')} />
      {got.length ? (
        <Row gap={10}>
          {got.slice(0, 3).map((a) => (
            <View key={a.id} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
              <Icon name="star" size={22} color={colors.legendary} />
              <Txt v="caption" center numberOfLines={2} style={{ paddingHorizontal: 6 }}>{a.name}</Txt>
            </View>
          ))}
        </Row>
      ) : <Txt v="bodyS" color={colors.textTertiary}>Finish your first mission to earn one.</Txt>}

      <Pressable onPress={() => { tap(); setMore(!more); }} style={{ alignSelf: 'center', padding: 8 }}>
        <Txt v="bodyMStrong" color={colors.accentLight}>{more ? 'Hide stats' : 'More stats'}</Txt>
      </Pressable>
      {more && (
        <>
          <Card><CategoryChart xp={s.xp} range={30} /></Card>
          <Row gap={10}>
            {[['Mission history', '/history'], ['XP history', '/xp'], ['Daily report', '/report']].map(([l, h]) => (
              <Pressable key={l} onPress={() => router.push(h as never)} style={{ flex: 1, paddingVertical: 12, borderRadius: radius.lg, alignItems: 'center', backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}><Txt v="caption">{l}</Txt></Pressable>
            ))}
          </Row>
        </>
      )}
    </Screen>
  );
}

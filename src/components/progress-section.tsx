import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CategoryChart } from '@/components/category-chart';
import { CharacterCard } from '@/components/character';
import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Card, Row, SectionHeader, tap, Txt } from '@/components/ui';
import { WeekBars } from '@/components/week-bars';
import { ACHIEVEMENTS } from '@/data/content';
import { pathStats } from '@/data/paths';
import { lastDays } from '@/lib/dates';
import { streak, useApp } from '@/store/app';
import { colors, pathColors, radius } from '@/theme';

/** Progress, simply: who you're becoming, this week, your skills, your achievements. */
export function ProgressSection() {
  const s = useApp();
  const [more, setMore] = useState(false);
  const week = lastDays(7);
  const weekXp = s.xp.filter((e) => week.includes(e.date)).reduce((a, e) => a + e.amount, 0);
  const weekDone = Object.values(s.completions).reduce((a, l) => a + l.filter((d) => week.includes(d)).length, 0);
  const spiritual = s.profile.areas.includes('spiritual') || !!s.profile.faith;
  const paths = pathStats(s).filter((p) => !p.private || spiritual).sort((a, b) => b.xp - a.xp).slice(0, 4);
  const got = ACHIEVEMENTS.filter((a) => s.achievements[a.id]).sort((a, b) => s.achievements[b.id] - s.achievements[a.id]);

  return (
    <>
      <SectionHeader title="Your progress" />
      <CharacterCard onPress={() => router.push('/character')} />

      {/* This week: three numbers and the bars in one panel, not four separate boxes. */}
      <Card style={{ gap: 14 }}>
        <Row gap={0} style={{ alignItems: 'stretch' }}>
          {[[weekDone, 'check-ins'], [weekXp.toLocaleString('en-US'), 'XP this week'], [streak(s), 'day streak']].map(([v, l], i) => (
            <View key={String(l)} style={{ flex: 1, minWidth: 0, paddingLeft: i ? 12 : 0, borderLeftWidth: i ? 1 : 0, borderColor: colors.borderSubtle }}>
              <Txt v="hudL" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{v}</Txt>
              <Txt v="caption" color={colors.textTertiary} numberOfLines={1}>{l}</Txt>
            </View>
          ))}
        </Row>
        <View style={{ height: 1, backgroundColor: colors.borderSubtle }} />
        <WeekBars days={7} />
      </Card>

      <SectionHeader title="Skills" action="Skill tree" onAction={() => router.push('/tree' as never)} />
      <Card style={{ gap: 14 }}>
        {paths.map((p) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}, level ${p.level}`} onPress={() => router.push(`/tree/${p.id}` as never)} style={{ gap: 6 }}>
            <Row between><Txt v="bodyMStrong">{p.name}</Txt><Txt v="caption" color={colors.textTertiary}>LV {p.level}</Txt></Row>
            <ProgressBar progress={p.xp > 0 ? p.progress : 0} height={3} color={pathColors[p.id]} />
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
      ) : <Txt v="bodyS" color={colors.textTertiary}>Finish your first habit to earn one.</Txt>}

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
    </>
  );
}

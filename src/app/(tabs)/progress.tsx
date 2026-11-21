import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { ProgressBar, RankLine, Ring, StatTile } from '@/components/rpg';
import { Card, Chip, IconTile, Row, Screen, SectionHeader, Txt } from '@/components/ui';
import { CategoryChart } from '@/components/category-chart';
import { WeekBars } from '@/components/week-bars';
import { ACHIEVEMENTS } from '@/data/content';
import { dateKey, lastDays, prettyDate } from '@/lib/dates';
import { consistency, dayStats, isDone, isScheduled, streak, totalXp, useApp } from '@/store/app';
import { colors, pillarColors } from '@/theme';

export default function Progress() {
  const s = useApp();
  const [range, setRange] = useState<7 | 30 | 90>(7);
  const days = lastDays(range);
  const totals = days.reduce((a, d) => { const x = dayStats(s, d); return { p: a.p + x.planned, d: a.d + x.done }; }, { p: 0, d: 0 });
  const xpRange = s.xp.filter((e) => days.includes(e.date)).reduce((a, e) => a + e.amount, 0);
  const tasksDone = s.tasks.filter((t) => t.done && days.includes(t.date)).length;
  const bestDay = Object.values(s.xp.reduce<Record<string, number>>((a, e) => ({ ...a, [e.date]: (a[e.date] ?? 0) + e.amount }), {})).reduce((a, b) => Math.max(a, b), 0);
  const goalsDone = s.goals.filter((g) => g.completedAt).length;
  const total = totalXp(s);

  const links: { icon: IconName; title: string; sub: string; href: string }[] = [
    { icon: 'flag', title: 'Daily report', sub: 'Completed, missed, reflection, weekly trend', href: '/report' },
    { icon: 'user', title: 'Stats', sub: 'Level, six stats, unlocks', href: '/character' },
    { icon: 'bolt', title: 'XP & rewards', sub: 'Every point and where it came from', href: '/xp' },
    { icon: 'star', title: 'Achievements', sub: `${Object.keys(s.achievements).length} unlocked`, href: '/achievements' },
    { icon: 'trophy', title: 'Leaderboards', sub: 'Global, friends, weekly', href: '/leaderboard' },
    { icon: 'users', title: 'Communities', sub: 'Unlocked by your rank', href: '/communities' },
    { icon: 'flame', title: 'Challenges', sub: 'Winter Arc, 30-day, Monk Mode…', href: '/challenges' },
  ];

  return (
    <Screen tabs>
      <Txt v="displayM">Progress</Txt>
      <Row gap={8}>
        {([7, 30, 90] as const).map((r) => <Chip key={r} label={r === 7 ? 'Week' : r === 30 ? 'Month' : '90 days'} selected={range === r} onPress={() => setRange(r)} />)}
      </Row>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
        <Ring progress={consistency(s) / 100} size={112}>
          <Txt v="hudL">{consistency(s)}</Txt>
          <Txt v="caption" color={colors.textTertiary}>CONSISTENCY</Txt>
        </Ring>
        <View style={{ flex: 1, gap: 6 }}>
          <Txt v="headingS">{totals.p ? `${Math.round((totals.d / totals.p) * 100)}% of habits done` : 'No habits planned yet'}</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Consistency weighs your last 7 days most. One missed day never resets it to zero.</Txt>
        </View>
      </Card>

      <Row gap={10}>
        <StatTile value={String(streak(s))} label="Day streak" icon="flame" />
        <StatTile value={xpRange.toLocaleString('en-US')} label="XP earned" icon="bolt" />
        <StatTile value={String(tasksDone)} label="Tasks done" icon="check" />
      </Row>

      <SectionHeader title="Daily completion" />
      <Card><WeekBars days={7} /></Card>

      <SectionHeader title="Growth by category" />
      <Card><CategoryChart xp={s.xp} range={range} /></Card>

      <SectionHeader title="Rank" action="View" onAction={() => router.push('/rank')} />
      <Card><RankLine total={total} achievements={Object.keys(s.achievements).length} bestStreak={s.bestStreak} /></Card>

      <SectionHeader title="Habits" />
      <View style={{ gap: 8 }}>
        {s.habits.map((h) => {
          const planned = days.filter((d) => isScheduled(h, d) && new Date(d + 'T23:59:59').getTime() >= h.createdAt);
          const done = planned.filter((d) => isDone(s, h.id, d)).length;
          const pct = planned.length ? done / planned.length : 0;
          return (
            <Card key={h.id} style={{ gap: 8, paddingVertical: 12 }} onPress={() => router.push(`/habit/${h.id}`)}>
              <Row between><Txt v="bodyMStrong">{h.title}</Txt><Txt v="hudS" color={colors.textSecondary}>{done}/{planned.length}</Txt></Row>
              <ProgressBar progress={pct} height={6} color={pillarColors[h.pillar]} />
            </Card>
          );
        })}
      </View>

      <SectionHeader title="Personal records" />
      <Row gap={10}>
        <StatTile value={bestDay.toLocaleString('en-US')} label="Best day XP" />
        <StatTile value={String(goalsDone)} label="Goals done" />
        <StatTile value={String(Object.values(s.completions).reduce((a, l) => a + l.length, 0))} label="Habits done" />
      </Row>

      {Object.keys(s.achievements).length > 0 && (
        <>
          <SectionHeader title="Achievement history" action="All" onAction={() => router.push('/achievements')} />
          <Card style={{ gap: 10 }}>
            {ACHIEVEMENTS.filter((a) => s.achievements[a.id]).sort((a, b) => s.achievements[b.id] - s.achievements[a.id]).slice(0, 8).map((a) => (
              <Row key={a.id} gap={10}>
                <Icon name="star" size={16} color={colors.accentLight} />
                <Txt v="bodyM" style={{ flex: 1 }}>{a.name}</Txt>
                <Txt v="caption" color={colors.textTertiary}>{prettyDate(dateKey(new Date(s.achievements[a.id])))}</Txt>
              </Row>
            ))}
          </Card>
        </>
      )}

      <View style={{ gap: 8 }}>
        {links.map((l) => (
          <Card key={l.title} onPress={() => router.push(l.href as never)} style={{ paddingVertical: 12 }}>
            <Row>
              <IconTile icon={l.icon} color={colors.accent} />
              <View style={{ flex: 1, gap: 2 }}><Txt v="headingS">{l.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{l.sub}</Txt></View>
              <Icon name="chevR" size={18} color={colors.textTertiary} />
            </Row>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

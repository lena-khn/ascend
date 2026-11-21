import { View } from 'react-native';

import { CountUp, ProgressBar, RankLine, XPBar } from '@/components/rpg';
import { Card, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { dateKey, prettyDate } from '@/lib/dates';
import { DAILY_XP_CAP, XP } from '@/lib/xp';
import { totalXp, useApp, xpOn } from '@/store/app';
import { colors } from '@/theme';

const RULES = [
  ['Habit', `+${XP.habit.easy}–${XP.habit.hard}`], ['Task (done later in the day)', `+${XP.task.low}–${XP.task.high}`], ['Routine complete', `+${XP.routineComplete}`],
  ['Goal milestone', `+${XP.milestone}`], ['Goal complete', `+${XP.goalComplete}`], ['Daily quest', `+${XP.quest}`], ['Check-in', `+${XP.checkIn}`], ['Comeback mission', `+${XP.comeback}`],
];

export default function XpScreen() {
  const s = useApp();
  const total = totalXp(s);
  const today = dateKey();
  const byDay = s.xp.slice().reverse().reduce<Record<string, typeof s.xp>>((a, e) => ({ ...a, [e.date]: [...(a[e.date] ?? []), e] }), {});

  return (
    <Screen>
      <TopBar title="XP & rewards" />
      <Card style={{ alignItems: 'center', gap: 6 }}>
        <Txt v="hudS" color={colors.textTertiary}>TOTAL XP</Txt>
        <CountUp value={total} v="hudXL" />
        <View style={{ alignSelf: 'stretch', gap: 12, marginTop: 8 }}><XPBar total={total} /><RankLine total={total} achievements={Object.keys(s.achievements).length} bestStreak={s.bestStreak} /></View>
      </Card>
      <Card>
        <Row between><Txt v="headingS">Today</Txt><Txt v="hudM">{xpOn(s, today)} / {DAILY_XP_CAP}</Txt></Row>
        <ProgressBar progress={xpOn(s, today) / DAILY_XP_CAP} height={6} />
        <Txt v="bodyS" color={colors.textSecondary}>The daily cap keeps XP honest: it rewards steady effort, not grinding all night.</Txt>
      </Card>
      <SectionHeader title="How you earn XP" />
      <Card style={{ gap: 8 }}>
        {RULES.map(([k, v]) => <Row key={k} between><Txt v="bodyM" color={colors.textSecondary}>{k}</Txt><Txt v="hudS" color={colors.accentLight}>{v}</Txt></Row>)}
        <Txt v="caption" color={colors.textTertiary}>XP can’t be bought. Past days can be corrected but don’t earn XP. Undoing something removes its XP.</Txt>
      </Card>
      <SectionHeader title="History" />
      {Object.keys(byDay).length === 0 && <Txt v="bodyS" color={colors.textTertiary}>Complete a habit to earn your first XP.</Txt>}
      {Object.entries(byDay).slice(0, 14).map(([d, list]) => (
        <Card key={d} style={{ gap: 8 }}>
          <Row between><Txt v="headingS">{d === today ? 'Today' : prettyDate(d)}</Txt><Txt v="hudS" color={colors.accent}>+{list.reduce((a, e) => a + e.amount, 0)} XP</Txt></Row>
          {list.map((e) => <Row key={e.id} between><Txt v="bodyS" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>{e.label}</Txt><Txt v="hudS">+{e.amount}</Txt></Row>)}
        </Card>
      ))}
    </Screen>
  );
}

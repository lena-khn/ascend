import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { HabitRow, TaskRow } from '@/components/rows';
import { CountUp, ProgressBar, RankLine, Ring, StatTile, XPBar } from '@/components/rpg';
import { Card, IconButton, IconTile, Row, Screen, SectionHeader, tap, Txt } from '@/components/ui';
import { WeekBars } from '@/components/week-bars';
import { CHALLENGES } from '@/data/content';
import { daysBetween, dateKey, greeting, prettyDate } from '@/lib/dates';
import { DAILY_XP_CAP } from '@/lib/xp';
import { consistency, dayStats, isDone, isScheduled, recoverableDay, streak, totalXp, useApp, xpOn } from '@/store/app';
import { colors, pillarColors, radius } from '@/theme';

export default function Home() {
  const s = useApp();
  const insets = useSafeAreaInsets();
  const today = dateKey();
  const todays = useMemo(() => s.habits.filter((h) => isScheduled(h, today)).sort((a, b) => a.time.localeCompare(b.time)), [s.habits, today]);
  const tasks = s.tasks.filter((t) => t.date === today);
  const st = dayStats(s, today);
  const doneTasks = tasks.filter((t) => t.done).length;
  const progress = (st.done + doneTasks) / Math.max(1, st.planned + tasks.length);
  const total = totalXp(s);
  const earnedToday = xpOn(s, today);
  const missed = recoverableDay(s);
  const arc = s.arc;
  const arcDef = arc ? CHALLENGES.find((c) => c.id === arc.challengeId) : null;
  const arcDay = arc ? Math.min(arc.days, daysBetween(arc.startDate, today) + 1) : 0;
  const checkedIn = s.checkIns.some((c) => c.date === today);

  return (
    <View style={{ flex: 1 }}>
      <Screen tabs>
        <Row between>
          <View style={{ gap: 2 }}>
            <Txt v="bodyS" color={colors.textTertiary}>{prettyDate(today)}</Txt>
            <Txt v="displayM">{greeting()}, {s.profile.name || 'friend'}</Txt>
          </View>
          <Row gap={8}>
            <IconButton icon="sparkles" label="Coach" onPress={() => router.push('/coach')} />
            <IconButton icon="trophy" label="Leaderboard" onPress={() => router.push('/leaderboard')} />
          </Row>
        </Row>

        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <Ring progress={progress} size={112} stroke={10}>
            <Txt v="hudL">{Math.round(progress * 100)}%</Txt>
            <Txt v="caption" color={colors.textTertiary}>TODAY</Txt>
          </Ring>
          <View style={{ flex: 1, gap: 10 }}>
            <XPBar total={total} />
            <Row gap={6}>
              <Icon name="bolt" size={14} color={colors.accentLight} filled />
              <Txt v="bodyS" color={colors.textSecondary}>{earnedToday} / {DAILY_XP_CAP} XP today</Txt>
            </Row>
            <Pressable onPress={() => router.push('/rank')}><RankLine total={total} /></Pressable>
          </View>
        </Card>

        <Row gap={10}>
          <StatTile value={String(streak(s))} label="Day streak" icon="flame" />
          <StatTile value={`${consistency(s)}`} label="Consistency" icon="chart" />
          <Pressable style={{ flex: 1 }} onPress={() => router.push('/xp')}>
            <Card style={{ gap: 4, padding: 14 }}>
              <Icon name="bolt" size={18} color={colors.accent} />
              <CountUp value={total} />
              <Txt v="bodyS" color={colors.textSecondary}>Total XP</Txt>
            </Card>
          </Pressable>
        </Row>

        {missed && (
          <Card accent={colors.accentLight} onPress={() => router.push(`/recover?date=${missed}`)}>
            <Row>
              <IconTile icon="refresh" color={colors.accentLight} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="headingS">Missed a day? Make it count.</Txt>
                <Txt v="bodyS" color={colors.textSecondary}>Do a short comeback mission to keep your streak.</Txt>
              </View>
              <Icon name="chevR" size={18} color={colors.textTertiary} />
            </Row>
          </Card>
        )}

        <SectionHeader title="Today’s habits" action={`${st.done}/${st.planned}`} onAction={() => router.push('/habits')} />
        <View style={{ gap: 8 }}>
          {todays.length ? todays.map((h) => <HabitRow key={h.id} habit={h} done={isDone(s, h.id, today)} onToggle={() => s.toggleHabit(h.id)} />) : (
            <Card><Txt v="bodyM" color={colors.textSecondary}>Rest day. Nothing scheduled — recovery counts too.</Txt></Card>
          )}
        </View>

        <SectionHeader title="Tasks" action="Plan day" onAction={() => router.push('/planner')} />
        <View style={{ gap: 8 }}>
          {tasks.map((t) => <TaskRow key={t.id} task={t} onToggle={() => s.toggleTask(t.id)} />)}
          <Pressable onPress={() => { tap(); router.push('/quick-add?type=task'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong }}>
            <Icon name="plus" size={18} color={colors.textSecondary} />
            <Txt v="bodyM" color={colors.textSecondary}>Add a task</Txt>
          </Pressable>
        </View>

        <Card onPress={() => router.push('/quests')}>
          <Row>
            <IconTile icon="target" color={colors.accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="headingS">Daily quests</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>3 quests · up to +90 XP</Txt>
            </View>
            <Icon name="chevR" size={18} color={colors.textTertiary} />
          </Row>
        </Card>

        {arc && arcDef ? (
          <Card accent={colors.accent} onPress={() => router.push(`/challenge/${arc.challengeId}`)}>
            <Row between>
              <Txt v="hudS" color={colors.accentLight}>{arcDef.name.toUpperCase()}</Txt>
              <Txt v="hudS" color={colors.textSecondary}>DAY {arcDay} / {arc.days}</Txt>
            </Row>
            <ProgressBar progress={arcDay / arc.days} height={6} />
            <Row between>
              <Txt v="bodyS" color={colors.textSecondary}>{checkedIn ? 'Checked in today. Nice.' : 'Your crew is waiting for today’s check-in.'}</Txt>
              {!checkedIn && <Txt v="bodyMStrong" color={colors.accent} onPress={() => router.push('/check-in')}>Check in</Txt>}
            </Row>
          </Card>
        ) : (
          <Card onPress={() => router.push('/challenge/winter-arc')}>
            <Row>
              <IconTile icon="flame" color={colors.accent} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="headingS">Start your Winter Arc</Txt>
                <Txt v="bodyS" color={colors.textSecondary}>90 days. Your rules. Nobody does it alone.</Txt>
              </View>
              <Icon name="chevR" size={18} color={colors.textTertiary} />
            </Row>
          </Card>
        )}

        {s.goals.length > 0 && (
          <>
            <SectionHeader title="Active goals" action="All goals" onAction={() => router.push('/goals')} />
            {s.goals.filter((g) => !g.completedAt).slice(0, 2).map((g) => {
              const done = g.milestones.filter((m) => m.done).length;
              return (
                <Card key={g.id} onPress={() => router.push(`/goal/${g.id}`)} style={{ gap: 10 }}>
                  <Row between><Txt v="bodyMStrong">{g.title}</Txt><Txt v="hudS" color={colors.textSecondary}>{Math.round((done / Math.max(1, g.milestones.length)) * 100)}%</Txt></Row>
                  <ProgressBar progress={done / Math.max(1, g.milestones.length)} height={6} color={pillarColors[g.pillar]} />
                </Card>
              );
            })}
          </>
        )}

        <SectionHeader title="This week" action="Stats" onAction={() => router.push('/progress')} />
        <Card><WeekBars /></Card>
      </Screen>

      <Pressable accessibilityLabel="Quick add" onPress={() => { tap(); router.push('/quick-add'); }}
        style={({ pressed }) => ({ position: 'absolute', right: 20, bottom: insets.bottom + 92, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1, shadowColor: colors.accent, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 10 })}>
        <Icon name="plus" size={26} color={colors.textOnAccent} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

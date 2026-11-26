import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { MissionCard } from '@/components/mission';
import { ProgressBar } from '@/components/rpg';
import { TaskRow } from '@/components/rows';
import { Button, Card, Empty, IconButton, IconTile, Row, Screen, SectionHeader, tap, TopBar, Txt } from '@/components/ui';
import { BOSSES } from '@/data/bosses';
import { CHALLENGES, DAILY_QUESTS, WEEKLY_CHALLENGE } from '@/data/content';
import { pathStats } from '@/data/paths';
import { todaysMissions } from '@/lib/adapt';
import { bossProgress } from '@/lib/boss';
import { dateKey, daysBetween, lastDays, prettyDate } from '@/lib/dates';
import { XP } from '@/lib/xp';
import { isDone, useApp } from '@/store/app';
import { colors, pillarColors, radius } from '@/theme';

const TABS = ['Daily', 'Weekly', 'Main', 'Side', 'Boss', 'Event'] as const;
type Tab = (typeof TABS)[number];

/** The quest log: every kind of mission in one place, from today's to your life goals. */
export default function QuestLog() {
  const s = useApp();
  const [tab, setTab] = useState<Tab>('Daily');
  const today = dateKey();
  const plan = todaysMissions(s);
  const habitsToday = Object.values(s.completions).filter((l) => l.includes(today)).length;
  const pri = s.tasks.filter((t) => t.date === today && t.priority === 'high');
  const progress: Record<string, number> = {
    'q-habits': Math.min(3, habitsToday),
    'q-priority': pri.length > 0 && pri.every((t) => t.done) ? 1 : 0,
    'q-checkin': s.checkIns.some((c) => c.date === today) ? 1 : 0,
  };
  const week = lastDays(7);
  const workouts = s.workouts.filter((w) => week.includes(w.date)).length;
  const claimed = (id: string) => s.xp.some((e) => e.ref === `quest:${id}:${today}`);
  const claim = (id: string, title: string) => s.claimReward(`quest:${id}:${today}`, XP.quest, title, 'quest');
  const weekRef = `weekly:${week[0]}`;
  const weeklyClaimed = s.xp.some((e) => e.ref === weekRef);
  const side = s.tasks.filter((t) => !t.done && !t.movedTo && t.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const nextNodes = pathStats(s).filter((p) => !p.private && p.xp > 0).map((p) => ({ p, n: p.nodes.find((n) => n.level > p.level) })).filter((x) => x.n).slice(0, 4);

  return (
    <Screen>
      <TopBar title="Bonus missions" right={<IconButton icon="clock" label="Completion history" onPress={() => router.push('/history' as never)} />} />
      <View style={{ flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
        {TABS.map((t) => (
          <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => { tap(); setTab(t); }}
            style={{ flex: 1, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t ? colors.accent : 'transparent' }}>
            <Txt v="bodyS" color={tab === t ? colors.textOnAccent : colors.textSecondary}>{t}</Txt>
          </Pressable>
        ))}
      </View>

      {tab === 'Daily' && (
        <>
          <SectionHeader title="Daily missions" action="Resets at midnight" />
          {plan.main.length ? <View style={{ gap: 8 }}>{plan.main.map((h) => <MissionCard key={h.id} habit={h} done={isDone(s, h.id, today)} at={s.completedAt[`${h.id}:${today}`]} />)}</View>
            : <Empty icon="target" title="No missions today" body="Rest day, or add one from your plan." />}
          <SectionHeader title="Daily bounties" />
          <View style={{ gap: 8 }}>
            {DAILY_QUESTS.map((q) => {
              const p = progress[q.id] ?? 0;
              const complete = p >= q.target;
              return (
                <Card key={q.id} accent={complete ? colors.accent : undefined}>
                  <Row>
                    <IconTile icon={q.icon} color={pillarColors[q.pillar]} />
                    <View style={{ flex: 1, gap: 2 }}><Txt v="headingS">{q.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{Math.min(p, q.target)} / {q.target} {q.unit}</Txt></View>
                    {complete ? (claimed(q.id) ? <Txt v="hudS" color={colors.accentLight}>CLAIMED</Txt> : <Button label={`+${XP.quest} XP`} style={{ height: 36, paddingHorizontal: 14 }} onPress={() => claim(q.id, q.title)} />)
                      : <Txt v="hudS" color={colors.textSecondary}>+{XP.quest} XP</Txt>}
                  </Row>
                  <ProgressBar progress={p / q.target} height={6} />
                </Card>
              );
            })}
          </View>
        </>
      )}

      {tab === 'Weekly' && (
        <>
          <SectionHeader title="Weekly mission" />
          <Card accent={colors.accent}>
            <Txt v="hudS" color={colors.accentLight}>THIS WEEK</Txt>
            <Txt v="headingL">{WEEKLY_CHALLENGE.title}</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>Any kind of training counts. Rest days count as training too.</Txt>
            <Row between><Txt v="hudM">{Math.min(workouts, WEEKLY_CHALLENGE.target)} / {WEEKLY_CHALLENGE.target}</Txt><Txt v="hudS" color={colors.accentLight}>+{WEEKLY_CHALLENGE.reward} XP</Txt></Row>
            <ProgressBar progress={workouts / WEEKLY_CHALLENGE.target} />
            {!s.weeklyChallengeJoined ? <Button label="Accept mission" onPress={s.joinWeeklyChallenge} />
              : workouts >= WEEKLY_CHALLENGE.target && !weeklyClaimed ? <Button label={`Claim +${WEEKLY_CHALLENGE.reward} XP`} onPress={() => s.claimReward(weekRef, WEEKLY_CHALLENGE.reward, WEEKLY_CHALLENGE.title, 'weekly')} /> : null}
          </Card>
          {s.plan && (
            <>
              <SectionHeader title="Weekly objectives" />
              <Card style={{ gap: 8 }}>
                {s.plan.sections.filter((x) => x.status === 'accepted').flatMap((x) => x.weekly).slice(0, 8).map((w) => <Row key={w} gap={10}><Icon name="flag" size={14} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>{w}</Txt></Row>)}
              </Card>
            </>
          )}
        </>
      )}

      {tab === 'Main' && (
        <>
          <SectionHeader title="Main quests" action="New" onAction={() => router.push('/goal/new')} />
          {s.goals.filter((g) => !g.completedAt).length ? (
            <View style={{ gap: 8 }}>
              {s.goals.filter((g) => !g.completedAt).map((g) => {
                const done = g.milestones.filter((m) => m.done).length;
                const left = daysBetween(today, g.deadline);
                return (
                  <Card key={g.id} onPress={() => router.push(`/goal/${g.id}`)}>
                    <Txt v="hudS" color={colors.accentLight}>MAIN QUEST · {left >= 0 ? `${left} DAYS LEFT` : 'OVERDUE'}</Txt>
                    <Txt v="headingM">{g.title}</Txt>
                    <ProgressBar progress={g.milestones.length ? done / g.milestones.length : 0} height={6} />
                    <Txt v="bodyS" color={colors.textTertiary}>{done}/{g.milestones.length} milestones · due {prettyDate(g.deadline)}</Txt>
                  </Card>
                );
              })}
            </View>
          ) : <Empty icon="target" title="No main quest yet" body="Main quests are your big life goals. Daily missions move you towards them." action="Add a main quest" onAction={() => router.push('/goal/new')} />}
          {nextNodes.length > 0 && (
            <>
              <SectionHeader title="Personal milestones" action="Skills" onAction={() => router.push('/tree' as never)} />
              <Card style={{ gap: 10 }}>
                {nextNodes.map(({ p, n }) => <Row key={p.id} gap={10}><Icon name={p.icon} size={16} color={colors.accentLight} /><Txt v="bodyM" style={{ flex: 1 }}>{p.name} {n!.level}: {n!.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{p.toNext} XP</Txt></Row>)}
              </Card>
            </>
          )}
        </>
      )}

      {tab === 'Side' && (
        <>
          <SectionHeader title="Extra missions" action="Planner" onAction={() => router.push('/planner')} />
          <Txt v="bodyS" color={colors.textSecondary}>Everyday responsibilities: shopping, assignments, appointments. They keep life running; only goal-linked ones earn XP.</Txt>
          {side.length ? <View style={{ gap: 8 }}>{side.slice(0, 12).map((t) => <TaskRow key={t.id} task={t} onToggle={() => s.toggleTask(t.id)} />)}</View>
            : <Empty icon="check" title="Nothing on the board" body="Add a side quest with the + button." />}
        </>
      )}

      {tab === 'Event' && (
        <>
          <SectionHeader title="Seasonal challenge" action="All seasons" onAction={() => router.push('/challenges')} />
          {s.arc ? (
            <Card accent={colors.accent} onPress={() => router.push(`/challenge/${s.arc!.challengeId}` as never)}>
              <Txt v="hudS" color={colors.accentLight}>ACTIVE · DAY {Math.min(s.arc.days, daysBetween(s.arc.startDate, today) + 1)} OF {s.arc.days}</Txt>
              <Txt v="headingM">{CHALLENGES.find((c) => c.id === s.arc!.challengeId)?.name ?? 'Your season'}</Txt>
              <ProgressBar progress={Math.min(1, (daysBetween(s.arc.startDate, today) + 1) / s.arc.days)} height={6} />
            </Card>
          ) : <Empty icon="flame" title="No season running" body="Join a seasonal challenge like Winter Arc." action="See seasons" onAction={() => router.push('/challenges')} />}
          <SectionHeader title="Special events" />
          <Card onPress={() => router.push('/events' as never)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon name="flag" size={20} color={colors.accentLight} />
            <View style={{ flex: 1 }}><Txt v="headingS">Community events</Txt><Txt v="bodyS" color={colors.textSecondary}>Discipline week, reading month, guild vs guild — with real players.</Txt></View>
            <Icon name="chevR" size={16} color={colors.textTertiary} />
          </Card>
        </>
      )}

      {tab === 'Boss' && (
        <>
          <SectionHeader title="Boss challenges" action="All bosses" onAction={() => router.push('/bosses' as never)} />
          {BOSSES.filter((b) => s.bosses[b.id] && !s.bosses[b.id].wonAt).map((b) => {
            const p = bossProgress(b.id, s.bosses[b.id], s);
            return (
              <Card key={b.id} accent={colors.accent} onPress={() => router.push(`/boss/${b.id}` as never)}>
                <Txt v="hudS" color={colors.accentLight}>ACTIVE · DAY {p.day} OF {b.days}</Txt>
                <Txt v="headingM">{b.name}</Txt>
                <ProgressBar progress={p.hp} height={8} color={colors.danger} />
                <Txt v="bodyS" color={colors.textTertiary}>{b.stages[p.stage]} · {p.todayDone ? 'today’s hit landed' : b.daily}</Txt>
              </Card>
            );
          })}
          <Button label="Choose a boss to fight" kind="secondary" icon="swords" onPress={() => router.push('/bosses' as never)} />
        </>
      )}
    </Screen>
  );
}

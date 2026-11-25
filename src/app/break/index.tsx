import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { confirmDelete } from '@/components/break';
import { Icon } from '@/components/icon';
import { PressScale } from '@/components/motion';
import { QuitProgressCard, useNow, useQuitMilestoneCheck } from '@/components/quit';
import { ProgressBar } from '@/components/rpg';
import { Button, Card, IconButton, IconTile, Row, Screen, SectionHeader, success, tap, TopBar, Txt } from '@/components/ui';
import { bestRun, cleanDays, currentRun, nextAction, nextMilestone, patterns, PRESETS, type BadHabit } from '@/lib/break-core';
import { addDays, dateKey } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';

/**
 * Break Bad Habits: the habits you chose to change, how it's going, one next action and the
 * "I'm having an urge" button. Kept short on purpose — details live on each habit's page.
 */
export default function BreakHub() {
  const breaks = useApp((s) => s.breaks);
  const today = dateKey();
  const wipe = useApp((s) => s.wipeBreaks);
  const [showArchived, setShowArchived] = useState(false);
  const live = breaks.habits.filter((h) => !h.archivedAt);
  const archived = breaks.habits.filter((h) => h.archivedAt);
  const next = nextAction(breaks, today, new Date().getHours());
  const insight = patterns(breaks.logs).insights[0];
  const timers = useApp((s) => s.quit.timers);
  const wipeQuit = useApp((s) => s.wipeQuit);
  const liveTimers = timers.filter((t) => !t.archivedAt);
  const archivedTimers = timers.filter((t) => t.archivedAt);
  const now = useNow(30_000);
  useQuitMilestoneCheck();

  return (
    <Screen footer={live.length || liveTimers.length ? <Button label="I’m having an urge" icon="shield" onPress={() => router.push('/break/urge' as never)} /> : undefined}>
      <TopBar title="Break Bad Habits" right={<IconButton icon="plus" label="Add a habit to change" onPress={() => router.push('/break/new' as never)} />} />

      <SectionHeader title="Quit Counter" action={liveTimers.length ? 'New timer' : undefined} onAction={() => router.push('/break/quit/new' as never)} />
      {liveTimers.map((t) => <QuitProgressCard key={t.id} t={t} now={now} />)}
      {!liveTimers.length && (
        <Card onPress={() => router.push('/break/quit/new' as never)} style={{ paddingVertical: 12 }}>
          <Row>
            <IconTile icon="clock" color={colors.accent} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt v="bodyMStrong">Start a quit timer</Txt>
              <Txt v="bodyS" color={colors.textTertiary}>Alcohol, vaping, smoking, gaming, spending and more. Quit or cut down.</Txt>
            </View>
            <Icon name="plus" size={18} color={colors.textSecondary} />
          </Row>
        </Card>
      )}
      {archivedTimers.length > 0 && showArchived && archivedTimers.map((t) => <QuitProgressCard key={t.id} t={t} now={t.archivedAt!} />)}

      <SectionHeader title="Habits to change" />
      {live.length === 0 ? <Start /> : (
        <>
          <Card accent={colors.accent} onPress={() => next.habitId && router.push(`/break/${next.habitId}` as never)}>
            <Row gap={8}><Icon name="sparkles" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>NEXT ACTION</Txt></Row>
            <Txt v="bodyM">{next.text}</Txt>
          </Card>

          {live.map((h) => <HabitControl key={h.id} h={h} />)}

          {insight && (
            <Card onPress={() => router.push(`/break/${live[0].id}` as never)}>
              <Row gap={8}><Icon name="brain" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>TRIGGER INSIGHT</Txt></Row>
              <Txt v="bodyM">{insight}</Txt>
            </Card>
          )}

          {archived.length + archivedTimers.length > 0 && (
            <>
              <SectionHeader title={`Archived · ${archived.length + archivedTimers.length}`} action={showArchived ? 'Hide' : 'Show'} onAction={() => setShowArchived(!showArchived)} />
              {showArchived && archived.map((h) => (
                <Card key={h.id} onPress={() => router.push(`/break/${h.id}` as never)} style={{ paddingVertical: 12 }}>
                  <Row><IconTile icon={h.icon} color={colors.textTertiary} /><Txt v="bodyMStrong" style={{ flex: 1 }}>{h.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{cleanDays(breaks.marks[h.id])} days</Txt></Row>
                </Card>
              ))}
            </>
          )}
        </>
      )}

      <Row gap={8} style={{ justifyContent: 'center' }}>
        <Icon name="lock" size={12} color={colors.textTertiary} />
        <Txt v="caption" color={colors.textTertiary}>Private to you. Never on leaderboards or feeds.</Txt>
      </Row>
      {breaks.habits.length > 0 && (
        <Button label="Delete all my Break Bad Habits records" kind="ghost" icon="trash" onPress={() => confirmDelete('Delete everything here?', 'All habits, days, urges, triggers, notes and challenges in Break Bad Habits are removed from this device for good.', () => wipe())} />
      )}
      {timers.length > 0 && (
        <Button label="Delete all my Quit Counter records" kind="ghost" icon="trash" onPress={() => confirmDelete('Delete every quit timer?', 'All timers, periods, milestones, cravings, setbacks and notes are removed from this phone and from your account for good. XP you already earned stays.', () => wipeQuit())} />
      )}
    </Screen>
  );
}

function HabitControl({ h }: { h: BadHabit }) {
  const marks = useApp((s) => s.breaks.marks[h.id]);
  const mark = useApp((s) => s.markBreakDay);
  const today = dateKey();
  const yesterday = addDays(today, -1);
  const run = currentRun(marks, today);
  const total = cleanDays(marks);
  const best = bestRun(marks);
  const nm = nextMilestone(run);
  const todayMark = marks?.[today];
  const needYesterday = h.startDate <= yesterday && !marks?.[yesterday];
  const day = needYesterday && !todayMark ? yesterday : today;
  const dayMark = marks?.[day];
  return (
    <Card onPress={() => router.push(`/break/${h.id}` as never)}>
      <Row>
        <IconTile icon={h.icon} color={colors.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="headingS" numberOfLines={1}>{h.title}</Txt>
          <Txt v="bodyS" color={colors.textTertiary} numberOfLines={1}>{h.goal === 'stop' ? 'Goal: stop' : `Goal: reduce${h.limit ? ` · ${h.limit}` : ''}`}</Txt>
        </View>
        <Icon name="chevR" size={18} color={colors.textTertiary} />
      </Row>
      <Row gap={16}>
        <View><Txt v="hudL">{run}</Txt><Txt v="caption" color={colors.textTertiary}>in a row</Txt></View>
        <View><Txt v="hudL">{total}</Txt><Txt v="caption" color={colors.textTertiary}>successful days</Txt></View>
        <View><Txt v="hudL">{best}</Txt><Txt v="caption" color={colors.textTertiary}>best run</Txt></View>
      </Row>
      {nm && (
        <Row gap={10}>
          <ProgressBar progress={run / nm} height={6} style={{ flex: 1 }} />
          <Txt v="caption" color={colors.textSecondary}>Next milestone: {nm} days</Txt>
        </Row>
      )}
      {dayMark ? (
        <Txt v="bodyS" color={dayMark === 'clean' ? colors.success : colors.textSecondary}>
          {dayMark === 'clean' ? `${day === today ? 'Today' : 'Yesterday'}: in control. Well done.` : `${day === today ? 'Today' : 'Yesterday'}: setback recorded. Your progress is still here.`}
        </Txt>
      ) : (
        <View style={{ gap: 8 }}>
          <Txt v="bodyS" color={colors.textSecondary}>{day === today ? 'How is today going?' : 'How did yesterday go?'}</Txt>
          <Row gap={8}>
            <Button label="In control" icon="check" style={{ flex: 1, height: 44 }} onPress={() => { if (mark(h.id, day, 'clean')) success(); }} />
            <Button label="Had a setback" kind="secondary" style={{ flex: 1, height: 44 }} onPress={() => router.push(`/break/setback?habit=${h.id}&date=${day}` as never)} />
          </Row>
        </View>
      )}
    </Card>
  );
}

function Start() {
  // One grouped list instead of a stack of cards: quicker to scan, less to read.
  return (
    <>
      <Txt v="bodyS" color={colors.textSecondary}>Pick one to reduce or stop.</Txt>
      <View style={{ borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
        {PRESETS.slice(0, 5).map((p, i) => (
          <PressScale key={p.id} accessibilityRole="button" accessibilityLabel={p.title} scaleTo={0.99} dimTo={0.7} onPress={() => { tap(); router.push(`/break/new?preset=${p.id}` as never); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderColor: colors.borderSubtle }}>
            <Icon name={p.icon} size={17} color={colors.textSecondary} />
            <Txt v="bodyMStrong" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{p.title}</Txt>
            <Icon name="chevR" size={16} color={colors.textTertiary} />
          </PressScale>
        ))}
        <PressScale accessibilityRole="button" accessibilityLabel="Write my own" scaleTo={0.99} dimTo={0.7} onPress={() => { tap(); router.push('/break/new' as never); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 16, borderTopWidth: 1, borderColor: colors.borderSubtle }}>
          <Icon name="plus" size={17} color={colors.accent} />
          <Txt v="bodyMStrong" style={{ flex: 1 }}>Write my own</Txt>
        </PressScale>
      </View>
    </>
  );
}

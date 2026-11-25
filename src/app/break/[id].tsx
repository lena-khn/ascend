import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { confirmDelete, ControlCalendar, Stat } from '@/components/break';
import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Button, Card, Chip, IconButton, Row, Screen, SectionHeader, success, TopBar, Txt } from '@/components/ui';
import {
  bestRun, BREAK_CHALLENGES, challengeProgress, challengeXp, cleanDays, coachPlan, CONTROL_MILESTONES, currentRun, MILESTONE_DAYS, patterns, timeBucket, type UrgeLog,
} from '@/lib/break-core';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { online, postActivity } from '@/lib/social';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function BadHabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const st = useApp((s) => s.breaks);
  const s = useApp();
  const [section, setSection] = useState<'progress' | 'plan' | 'history'>('progress');
  const h = st.habits.find((x) => x.id === id);
  const today = dateKey();
  if (!h) return <Screen><TopBar title="Habit" /><Txt v="bodyM" color={colors.textSecondary}>This habit was deleted.</Txt></Screen>;

  const marks = st.marks[h.id] ?? {};
  const logs = st.logs.filter((l) => l.habitId === h.id);
  const run = currentRun(marks, today);
  const best = bestRun(marks);
  const total = cleanDays(marks);
  const handled = logs.filter((l) => l.kind === 'urge' && l.outcome === 'resisted').length;
  const todayMark = marks[today];
  const yesterday = addDays(today, -1);

  return (
    <Screen footer={!h.archivedAt ? <Button label="I’m having an urge" icon="shield" onPress={() => router.push(`/break/urge?habit=${h.id}` as never)} /> : undefined}>
      <TopBar title={h.title} right={<IconButton icon="edit" label="Edit" onPress={() => router.push(`/break/new?id=${h.id}` as never)} />} />
      <Card>
        <Txt v="bodyMStrong">{h.goal === 'stop' ? 'Goal: stop' : `Goal: reduce${h.limit ? ` — ${h.limit}` : ''}`}</Txt>
        {h.why && <Txt v="bodyM" color={colors.textSecondary}>“{h.why}”</Txt>}
        <Txt v="caption" color={colors.textTertiary}>Started {prettyDate(h.startDate)}{h.archivedAt ? ` · archived ${prettyDate(h.archivedAt)}` : ''}</Txt>
      </Card>

      <Row gap={8}>
        <Stat value={run} label="days in a row" />
        <Stat value={total} label="successful days" />
        <Stat value={best} label="best run" />
      </Row>

      {!h.archivedAt && (
        <Card>
          {todayMark ? (
            <Txt v="bodyM" color={todayMark === 'clean' ? colors.success : colors.textSecondary}>{todayMark === 'clean' ? 'Today: in control.' : 'Today: setback recorded. Tomorrow is a fresh day.'}</Txt>
          ) : (
            <>
              <Txt v="bodyS" color={colors.textSecondary}>Check in for today</Txt>
              <Row gap={8}>
                <Button label="In control" icon="check" style={{ flex: 1, height: 44 }} onPress={() => { if (s.markBreakDay(h.id, today, 'clean')) success(); }} />
                <Button label="Had a setback" kind="secondary" style={{ flex: 1, height: 44 }} onPress={() => router.push(`/break/setback?habit=${h.id}&date=${today}` as never)} />
              </Row>
            </>
          )}
          {todayMark === 'clean' && <Button label="Actually, I had a setback" kind="ghost" onPress={() => router.push(`/break/setback?habit=${h.id}&date=${today}` as never)} />}
          {h.startDate <= yesterday && !marks[yesterday] && (
            <Row gap={8}>
              <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>Yesterday isn’t recorded.</Txt>
              <Chip label="In control" onPress={() => { if (s.markBreakDay(h.id, yesterday, 'clean')) success(); }} />
              <Chip label="Setback" onPress={() => router.push(`/break/setback?habit=${h.id}&date=${yesterday}` as never)} />
            </Row>
          )}
        </Card>
      )}

      <Row gap={8}>
        <Chip label="Progress" selected={section === 'progress'} onPress={() => setSection('progress')} />
        <Chip label="Plan" selected={section === 'plan'} onPress={() => setSection('plan')} />
        <Chip label={`History · ${logs.length}`} selected={section === 'history'} onPress={() => setSection('history')} />
      </Row>

      {section === 'progress' && (
        <>
          <Card><ControlCalendar marks={marks} start={h.startDate} /></Card>
          <Challenge habitId={h.id} />
          <SectionHeader title="Milestones" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {MILESTONE_DAYS.map((m) => {
              const got = best >= m;
              return (
                <View key={m} style={{ width: '23%', padding: 10, borderRadius: 14, alignItems: 'center', gap: 2, backgroundColor: got ? colors.accentSoft : colors.glassCard, borderWidth: 1, borderColor: got ? colors.accent : colors.glassBorder }}>
                  <Icon name={got ? 'star' : 'lock'} size={16} color={got ? colors.accent : colors.textTertiary} />
                  <Txt v="hudM" color={got ? colors.textPrimary : colors.textTertiary}>{m}d</Txt>
                  <Txt v="caption" color={colors.textTertiary}>+{CONTROL_MILESTONES[m]} XP</Txt>
                </View>
              );
            })}
          </View>
          <Txt v="caption" color={colors.textTertiary}>Milestones you reach stay yours, even after a setback. {handled ? `${handled} urge${handled === 1 ? '' : 's'} handled with the urge tool.` : ''}</Txt>
          {run >= 7 && <Share run={run} />}
        </>
      )}

      {section === 'plan' && <HabitPlan habitId={h.id} />}

      {section === 'history' && <History logs={logs} />}

      <SectionHeader title="Manage" />
      <Button label={h.archivedAt ? 'Restore habit' : 'Archive (keeps history)'} kind="secondary" icon="archive" onPress={() => s.archiveBadHabit(h.id, !h.archivedAt)} />
      <Button label="Delete habit and all its records" kind="ghost" icon="trash" onPress={() => confirmDelete('Delete this habit?', 'Every day, urge, trigger, note and challenge for it is removed from this device for good. XP you already earned stays.', () => { s.deleteBadHabit(h.id); router.back(); })} />
    </Screen>
  );
}

function HabitPlan({ habitId }: { habitId: string }) {
  const st = useApp((s) => s.breaks);
  const h = st.habits.find((x) => x.id === habitId)!;
  const plan = coachPlan(h, st, dateKey());
  const pat = patterns(st.logs.filter((l) => l.habitId === habitId));
  return (
    <>
      <Card accent={colors.accent}>
        <Row gap={8}><Icon name="sparkles" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>TODAY’S PLAN</Txt></Row>
        <Txt v="headingS">{plan.focus}</Txt>
        {plan.steps.map((x, i) => <Row key={i} gap={10} style={{ alignItems: 'flex-start' }}><Txt v="hudM" color={colors.accentLight}>{i + 1}</Txt><Txt v="bodyM" style={{ flex: 1 }}>{x}</Txt></Row>)}
      </Card>
      {plan.adjust && <Card><Txt v="hudS" color={colors.accentLight}>ADJUSTING YOUR PLAN</Txt><Txt v="bodyM">{plan.adjust}</Txt></Card>}
      <Card>
        <Txt v="hudS" color={colors.accentLight}>CHANGE YOUR SURROUNDINGS</Txt>
        {plan.environment.map((e) => <Row key={e} gap={10}><Icon name="check" size={14} color={colors.textSecondary} /><Txt v="bodyM" style={{ flex: 1 }}>{e}</Txt></Row>)}
      </Card>
      <Card>
        <Txt v="hudS" color={colors.accentLight}>REPLACEMENT ACTIONS</Txt>
        <Txt v="bodyS" color={colors.textSecondary}>Best first — the ones that have worked for you move up.</Txt>
        {plan.replacements.slice(0, 4).map((r) => <Txt key={r} v="bodyM">• {r}</Txt>)}
      </Card>
      <Card>
        <Txt v="hudS" color={colors.accentLight}>YOUR TRIGGERS</Txt>
        {pat.insights.length ? pat.insights.map((x) => <Txt key={x} v="bodyM">• {x}</Txt>) : <Txt v="bodyS" color={colors.textSecondary}>Use “I’m having an urge” or record setbacks a few times, and your patterns will show up here.</Txt>}
      </Card>
      <Txt v="caption" color={colors.textTertiary}>Your plan is generated on your device from your own records. It’s guidance, not medical advice.</Txt>
    </>
  );
}

function Challenge({ habitId }: { habitId: string }) {
  const st = useApp((s) => s.breaks);
  const start = useApp((s) => s.startBreakChallenge);
  const restart = useApp((s) => s.restartBreakChallenge);
  const remove = useApp((s) => s.removeBreakChallenge);
  const h = st.habits.find((x) => x.id === habitId)!;
  const [custom, setCustom] = useState(21);
  const marks = st.marks[habitId] ?? {};
  const mine = st.challenges.filter((c) => c.habitId === habitId);
  const active = mine.find((c) => !c.completedAt);
  const done = mine.filter((c) => c.completedAt);
  const suggested = [...BREAK_CHALLENGES].sort((a, b) => (b.preset === h.preset ? 1 : 0) - (a.preset === h.preset ? 1 : 0));
  return (
    <>
      <SectionHeader title="Challenge" />
      {active ? (() => {
        const p = challengeProgress(active, marks);
        return (
          <Card>
            <Txt v="headingS">{active.title}</Txt>
            <Row gap={10}><ProgressBar progress={p.done / p.total} height={8} style={{ flex: 1 }} /><Txt v="hudS">{p.done}/{p.total}</Txt></Row>
            <Txt v="bodyS" color={colors.textSecondary}>Counts the days you check in as in control since {prettyDate(active.startDate)}. A setback doesn’t erase your progress. Reward: +{challengeXp(active.days)} XP.</Txt>
            {active.attempts.length > 0 && <Txt v="caption" color={colors.textTertiary}>Earlier attempts: {active.attempts.map((a) => `${a.clean} days`).join(', ')}</Txt>}
            <Row gap={8}>
              {active.startDate !== dateKey() && <Button label="Restart" kind="secondary" style={{ flex: 1, height: 44 }} onPress={() => confirmDelete('Restart this challenge?', 'It starts again from today. Your earlier attempt is kept in history.', () => restart(active.id), 'Restart')} />}
              <Button label="Do it with friends" kind="secondary" icon="users" style={{ flex: 1, height: 44 }} onPress={() => router.push(`/event/new?template=${active.template && BREAK_CHALLENGES.some((t) => t.id === active.template) ? active.template : 'control-30'}` as never)} />
            </Row>
            <Button label="Leave challenge" kind="ghost" onPress={() => confirmDelete('Leave this challenge?', 'Your days stay recorded on the habit.', () => remove(active.id), 'Leave')} />
          </Card>
        );
      })() : (
        <Card>
          <Txt v="bodyS" color={colors.textSecondary}>A clear finish line helps. Pick one:</Txt>
          {suggested.map((t) => (
            <Row key={t.id} gap={10}>
              <View style={{ flex: 1 }}><Txt v="bodyMStrong">{t.title}</Txt><Txt v="caption" color={colors.textTertiary}>{t.detail} · +{challengeXp(t.days)} XP</Txt></View>
              <Chip label="Start" onPress={() => { if (start({ habitId, title: t.title, days: t.days, template: t.id })) success(); }} />
            </Row>
          ))}
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <Txt v="bodyMStrong">Custom:</Txt>
            {[3, 10, 21, 60, 90].map((d) => <Chip key={d} label={`${d} days`} selected={custom === d} onPress={() => setCustom(d)} />)}
          </Row>
          <Button label={`Start ${custom} days in control`} kind="secondary" onPress={() => { if (start({ habitId, title: `${custom} Days in Control: ${h.title}`, days: custom })) success(); }} />
        </Card>
      )}
      {done.map((c) => (
        <Row key={c.id} gap={10}><Icon name="trophy" size={16} color={colors.accent} /><Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{c.title} · completed {prettyDate(dateKey(new Date(c.completedAt!)))}</Txt></Row>
      ))}
    </>
  );
}

/** Optional, explicit sharing: only the number of days, never the habit itself. */
function Share({ run }: { run: number }) {
  const [state, setState] = useState<'idle' | 'sent' | 'offline'>('idle');
  return (
    <Card>
      <Txt v="bodyS" color={colors.textSecondary}>Want friends to cheer you on? Share only the number of days. The habit stays private.</Txt>
      {state === 'idle' && <Button label={`Share “${run} days in control”`} kind="secondary" icon="share" onPress={() => {
        if (!online()) { setState('offline'); return; }
        postActivity('self_control', `is ${run} days into a self-control challenge.`).catch(() => {});
        setState('sent');
      }} />}
      {state === 'sent' && <Txt v="bodyS" color={colors.success}>Shared with your friends.</Txt>}
      {state === 'offline' && <Txt v="bodyS" color={colors.textTertiary}>Sign in to share with friends.</Txt>}
    </Card>
  );
}

function History({ logs }: { logs: UrgeLog[] }) {
  const del = useApp((s) => s.deleteBreakLog);
  if (!logs.length) return <Txt v="bodyS" color={colors.textSecondary}>No urges or setbacks recorded yet.</Txt>;
  return (
    <>
      {logs.slice(0, 60).map((l) => (
        <Card key={l.id} style={{ gap: 6 }}>
          <Row between>
            <Txt v="bodyMStrong">{l.kind === 'setback' ? 'Setback' : l.outcome === 'resisted' ? 'Urge handled' : 'Urge'}</Txt>
            <Txt v="caption" color={colors.textTertiary}>{prettyDate(l.date)} · {timeBucket(l.at)}</Txt>
          </Row>
          {(l.trigger.emotions.length > 0 || l.trigger.place || l.trigger.people || l.trigger.before) && (
            <Txt v="bodyS" color={colors.textSecondary}>{[l.trigger.emotions.join(', '), l.trigger.place, l.trigger.people, l.trigger.before && `before: ${l.trigger.before}`].filter(Boolean).join(' · ')}</Txt>
          )}
          {l.replacement && <Txt v="bodyS" color={colors.textSecondary}>Instead: {l.replacement}{l.minutes ? ` (${l.minutes} min)` : ''}</Txt>}
          {l.note && <Txt v="bodyS">“{l.note}”</Txt>}
          <Row between>
            <Txt v="caption" color={colors.textTertiary}>{l.intensity ? `Intensity ${l.intensity}/5` : ''}{l.feelingAfter ? ` · felt ${l.feelingAfter}/5 after` : ''}</Txt>
            <Button label="Delete" kind="ghost" style={{ height: 32, paddingHorizontal: 8 }} onPress={() => confirmDelete('Delete this record?', 'It’s removed from this device for good.', () => del(l.id))} />
          </Row>
        </Card>
      ))}
    </>
  );
}

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Chip, Input, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { MISSED_MESSAGES } from '@/data/reset';
import { addDays, dateKey, lastDays, prettyDate } from '@/lib/dates';
import { dayStats, isDone, isScheduled, useApp } from '@/store/app';
import { colors, radius } from '@/theme';

/** Daily accountability report + weekly discipline trend. History is shown as it happened. */
export default function Report() {
  const { date: dParam } = useLocalSearchParams<{ date?: string }>();
  const s = useApp();
  const [date, setDate] = useState(dParam ?? dateKey());
  const existing = s.dayReflections.find((r) => r.date === date);
  const [well, setWell] = useState(existing?.well ?? '');
  const [stopped, setStopped] = useState(existing?.stopped ?? '');
  const [diff, setDiff] = useState(existing?.differently ?? '');
  const [prio, setPrio] = useState('');
  const isToday = date === dateKey();

  const habits = s.habits.filter((h) => isScheduled(h, date) && h.createdAt <= new Date(date + 'T23:59:59').getTime());
  const tasks = s.tasks.filter((t) => t.date === date);
  const doneH = habits.filter((h) => isDone(s, h.id, date));
  const missedH = habits.filter((h) => !isDone(s, h.id, date));
  const doneT = tasks.filter((t) => t.done);
  const missedT = tasks.filter((t) => !t.done);
  const xp = s.xp.filter((e) => e.date === date).reduce((a, e) => a + e.amount, 0);
  const totalItems = habits.length + tasks.length;
  const pct = totalItems ? Math.round(((doneH.length + doneT.length) / totalItems) * 100) : 0;
  const corrections = s.corrections.filter((c) => dateKey(new Date(c.at)) === date);
  const paused = s.paused.includes(date);

  // Weekly discipline trend: share of planned items completed, per week, last 6 weeks.
  const weeks = Array.from({ length: 6 }, (_, w) => {
    const days = lastDays(7, addDays(dateKey(), -7 * (5 - w)));
    const t = days.reduce((a, d) => { const x = dayStats(s, d); const tk = s.tasks.filter((k) => k.date === d); return { p: a.p + x.planned + tk.length, d: a.d + x.done + tk.filter((k) => k.done).length }; }, { p: 0, d: 0 });
    return t.p ? t.d / t.p : 0;
  });

  return (
    <Screen>
      <TopBar title={isToday ? 'Today’s report' : prettyDate(date)} />
      <Row between>
        <Chip label="‹ Day before" onPress={() => setDate(addDays(date, -1))} />
        {!isToday && <Chip label="Next ›" onPress={() => setDate(addDays(date, 1))} />}
      </Row>
      <Card>
        <Txt v="hudS" color={colors.accentLight}>YOUR DAILY RESULTS</Txt>
        {paused ? <Txt v="bodyM" color={colors.textSecondary}>Paused for rest. Nothing was planned, nothing was missed.</Txt> : (
          <>
            <Row between><Txt v="displayL">{pct}%</Txt><Txt v="hudL" color={colors.accentLight}>+{xp} XP</Txt></Row>
            {[[`Missions completed`, `${doneH.length}/${habits.length}`], [`Tasks completed`, `${doneT.length}/${tasks.length}`], [`Missed`, `${missedH.length + missedT.length}`]].map(([k, v]) => <Row key={k} between><Txt v="bodyM" color={colors.textSecondary}>{k}</Txt><Txt v="hudM">{v}</Txt></Row>)}
          </>
        )}
      </Card>
      <View style={{ gap: 6 }}>
        {[...doneH.map((h) => ({ k: h.id, t: h.title, ok: true, at: s.completedAt[`${h.id}:${date}`] })), ...doneT.map((t) => ({ k: t.id, t: t.title, ok: true, at: t.doneAt })), ...missedH.map((h) => ({ k: h.id, t: h.title, ok: false, at: undefined })), ...missedT.map((t) => ({ k: t.id, t: t.title, ok: false, at: undefined, task: t.id }))].map((x) => (
          <Row key={x.k} between style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: colors.bgSurface }}>
            <Txt v="bodyM" style={{ flex: 1 }}>{x.t}</Txt>
            <Txt v="hudS" color={x.ok ? colors.accentLight : isToday ? colors.textTertiary : colors.danger}>{x.ok ? `COMPLETED${x.at ? ' ' + new Date(x.at).toTimeString().slice(0, 5) : ''}` : isToday ? 'OPEN' : 'MISSED'}</Txt>
          </Row>
        ))}
      </View>
      {missedT.length > 0 && !isToday && <Button label={`Reschedule ${missedT.length} missed task${missedT.length > 1 ? 's' : ''} to today`} kind="secondary" onPress={() => missedT.forEach((t) => s.rescheduleTask(t.id, dateKey()))} />}
      {(missedH.length + missedT.length > 0) && <Txt v="bodyM" color={colors.textSecondary}>“{MISSED_MESSAGES[(date.charCodeAt(9) + missedH.length) % MISSED_MESSAGES.length]}”</Txt>}
      {corrections.length > 0 && <Card><Txt v="hudS" color={colors.textSecondary}>CORRECTIONS</Txt>{corrections.map((c) => <Txt key={c.at} v="bodyS" color={colors.textSecondary}>{c.label}: {c.reason}</Txt>)}</Card>}

      <SectionHeader title="Honest reflection" />
      <Input label="What went well today?" value={well} onChangeText={setWell} multiline />
      <Input label="What stopped you from finishing the rest?" value={stopped} onChangeText={setStopped} multiline />
      <Input label="What will you do differently tomorrow?" value={diff} onChangeText={setDiff} multiline />
      <Input label="Tomorrow’s top priority" value={prio} onChangeText={setPrio} placeholder="One thing that matters most" />
      <Button label={existing ? 'Update reflection' : 'Save reflection · +10 XP'} disabled={!well.trim() && !stopped.trim() && !diff.trim()} onPress={() => {
        s.addDayReflection({ well: well.trim(), stopped: stopped.trim(), differently: diff.trim() }, date);
        if (prio.trim()) s.addTask({ title: prio.trim(), priority: 'high', date: addDays(dateKey(), 1) });
        router.back();
      }} />

      <SectionHeader title="Weekly discipline trend" />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 110 }}>
          {weeks.map((w, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              <Txt v="caption" color={colors.textTertiary}>{Math.round(w * 100)}%</Txt>
              <View style={{ width: '100%', height: Math.max(4, w * 80), borderRadius: 6, backgroundColor: i === 5 ? colors.accent : colors.bgRaised }} />
            </View>
          ))}
        </View>
        <Txt v="bodyS" color={colors.textSecondary}>Share of planned missions and tasks completed each week. A trend, not a verdict on you.</Txt>
      </Card>
      <Button label={s.paused.includes(dateKey()) ? 'Resume my plan' : 'Pause for illness or rest'} kind="ghost" onPress={() => (s.paused.includes(dateKey()) ? s.resume() : router.push('/pause'))} />
    </Screen>
  );
}

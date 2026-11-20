import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { HabitRow } from '@/components/rows';
import { Button, Card, Chip, Empty, IconTile, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { addDays, dateKey, dayShort, fromKey } from '@/lib/dates';
import { isDone, isScheduled, useApp } from '@/store/app';
import { colors, radius } from '@/theme';

const ROUTINE_ICON = { morning: 'sun', night: 'moon', gym: 'dumbbell', study: 'book', work: 'bolt', custom: 'star' } as const;

export default function Habits() {
  const s = useApp();
  const [day, setDay] = useState(dateKey());
  const [view, setView] = useState<'day' | 'all'>('day');
  const week = Array.from({ length: 7 }, (_, i) => addDays(dateKey(), i - 6 + 3 > 0 ? i - 3 : i - 3));
  const list = view === 'day' ? s.habits.filter((h) => isScheduled(h, day)).sort((a, b) => a.time.localeCompare(b.time)) : s.habits;
  const isToday = day === dateKey();
  const isFuture = day > dateKey();

  return (
    <Screen>
      <TopBar title="" />
      <Row between>
        <Txt v="displayM">Habits</Txt>
        <Button label="New habit" icon="plus" kind="secondary" style={{ height: 40, paddingHorizontal: 16 }} onPress={() => router.push('/habit/new')} />
      </Row>

      <Row between>
        {week.map((d) => {
          const on = d === day;
          return (
            <Pressable key={d} onPress={() => setDay(d)} accessibilityLabel={d} style={{ width: 44, paddingVertical: 10, borderRadius: radius.lg, alignItems: 'center', gap: 4, backgroundColor: on ? colors.accent : colors.bgSurface, borderWidth: 1, borderColor: on ? colors.accent : colors.borderSubtle }}>
              <Txt v="caption" color={on ? colors.textOnAccent : colors.textTertiary}>{dayShort(d)}</Txt>
              <Txt v="hudM" color={on ? colors.textOnAccent : colors.textPrimary}>{fromKey(d).getDate()}</Txt>
            </Pressable>
          );
        })}
      </Row>

      <Row gap={8}>
        <Chip label="This day" selected={view === 'day'} onPress={() => setView('day')} />
        <Chip label="All habits" selected={view === 'all'} onPress={() => setView('all')} />
      </Row>

      {s.routines.length > 0 && view === 'day' && (
        <>
          <SectionHeader title="Routines" action="New routine" onAction={() => router.push('/routine/new')} />
          {s.routines.map((r) => {
            const total = r.habitIds.filter((id) => s.habits.some((h) => h.id === id && isScheduled(h, day))).length;
            const done = r.habitIds.filter((id) => isDone(s, id, day)).length;
            return (
              <Card key={r.id} onPress={() => router.push(`/routine/${r.id}`)}>
                <Row>
                  <IconTile icon={ROUTINE_ICON[r.kind]} color={colors.accent} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt v="headingS">{r.name}</Txt>
                    <Txt v="bodyS" color={colors.textTertiary}>{r.time} · {total} steps · +20 XP when complete</Txt>
                  </View>
                  <Txt v="hudM" color={done === total && total > 0 ? colors.accent : colors.textSecondary}>{done}/{total}</Txt>
                  <Icon name="chevR" size={18} color={colors.textTertiary} />
                </Row>
              </Card>
            );
          })}
        </>
      )}

      <SectionHeader title={view === 'day' ? (isToday ? 'Today' : isFuture ? 'Coming up' : 'History') : 'All habits'} />
      {!isToday && view === 'day' && !isFuture && <Txt v="bodyS" color={colors.textTertiary}>History is locked: past days show what really happened.</Txt>}
      {list.length === 0 ? (
        <Empty icon="calendar" title="Nothing here yet" body="Start with one small habit you can do even on a bad day." action="Add a habit" onAction={() => router.push('/habit/new')} />
      ) : (
        <View style={{ gap: 8 }}>
          {list.map((h) =>
            view === 'all' || isFuture ? (
              <Card key={h.id} onPress={() => router.push(`/habit/${h.id}`)} style={{ paddingVertical: 12 }}>
                <Row>
                  <IconTile icon={h.icon} color={colors.accent} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt v="bodyMStrong">{h.kind === 'break' ? `Avoid: ${h.title}` : h.title}</Txt>
                    <Txt v="bodyS" color={colors.textTertiary}>{h.days.length === 7 ? 'Every day' : h.days.map((d) => ['S', 'M', 'T', 'W', 'T', 'F', 'S'][d]).join(' ')} · {h.time}</Txt>
                  </View>
                  <Icon name="chevR" size={18} color={colors.textTertiary} />
                </Row>
              </Card>
            ) : (
              <HabitRow key={h.id} habit={h} done={isDone(s, h.id, day)} missed={!isToday && !isDone(s, h.id, day)} onToggle={() => s.toggleHabit(h.id, day)} />
            ),
          )}
        </View>
      )}
      <Txt v="caption" color={colors.textTertiary} center>Hold an open mission for details and reminders; hold a completed one to request a correction.</Txt>
    </Screen>
  );
}

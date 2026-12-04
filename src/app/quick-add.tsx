import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Option, Tray } from '@/components/choice';
import { PressScale } from '@/components/motion';
import { TASK_CATEGORIES } from '@/components/rows';
import { Button, IconButton, Input, Label, Row, tap, Txt } from '@/components/ui';
import { addDays, dateKey } from '@/lib/dates';
import { useApp, type TaskCategory } from '@/store/app';
import { colors, fonts, radius } from '@/theme';
import { track } from '@/lib/telemetry';

// Three kinds of thing, each with one plain sentence so nobody has to guess which to pick.
const KINDS: { id: string; label: string; sub: string; icon: IconName; href?: string }[] = [
  { id: 'habit', label: 'Habit', sub: 'Repeats', icon: 'flame', href: '/habit/new' },
  { id: 'task', label: 'To-do', sub: 'Once', icon: 'check' },
  { id: 'goal', label: 'Goal', sub: 'By a date', icon: 'target', href: '/goal/new' },
  { id: 'break', label: 'Break', sub: 'Bad habit', icon: 'shield', href: '/break' },
];

const CATEGORY_ICONS: Record<TaskCategory, IconName> = { personal: 'user', work: 'chart', school: 'book', shopping: 'wallet', appointment: 'calendar', errand: 'flag' };
const PRIORITIES = [{ id: 'high', label: 'High' }, { id: 'normal', label: 'Normal' }, { id: 'low', label: 'Low' }] as const;
const TIMES = [{ t: '09:00' }, { t: '12:00' }, { t: '15:00' }, { t: '18:00' }, { t: '21:00' }] as const;

const dayLabel = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });

export default function QuickAdd() {
  const params = useLocalSearchParams<{ type?: string }>();
  const addTask = useApp((s) => s.addTask);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'high' | 'normal' | 'low'>('normal');
  const [time, setTime] = useState<string | undefined>();
  const [category, setCategory] = useState<TaskCategory>('personal');
  const [tomorrow, setTomorrow] = useState(false);
  const [more, setMore] = useState(false);
  const today = dateKey();

  // Close the sheet and land on Home, whichever tab it was opened from.
  const goHome = () => { if (router.canDismiss()) router.dismiss(); router.navigate('/'); };

  const save = () => {
    if (!title.trim()) return;
    track('task_added', { tomorrow, more_options: more });
    addTask({ title: title.trim(), priority, time, category, date: tomorrow ? addDays(today, 1) : today });
    if (router.canGoBack()) router.back(); else router.replace('/');
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 20 }} keyboardShouldPersistTaps="handled">
      <Row between>
        <Txt v="headingL">Quick add</Txt>
        <IconButton icon="x" label="Close and go to Home" size={36} onPress={goHome} />
      </Row>
      <Row gap={8}>
        {KINDS.map((k) => {
          const on = k.id === 'task';
          return (
            <Pressable key={k.id} accessibilityRole="button" accessibilityLabel={`${k.label}: ${k.sub}`} onPress={() => { tap(); if (k.href) router.replace(k.href as never); }}
              style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 12, borderRadius: radius.lg, backgroundColor: on ? colors.accentSoft : colors.bgElevated, borderWidth: 1, borderColor: on ? colors.accent : colors.borderSubtle }}>
              <Icon name={k.icon} size={20} color={colors.textPrimary} />
              <Txt v="bodyMStrong">{k.label}</Txt>
              <Txt v="caption" color={colors.textTertiary}>{k.sub}</Txt>
            </Pressable>
          );
        })}
      </Row>
      <Input label="To-do" value={title} onChangeText={setTitle} placeholder={params.type === 'task' ? 'What needs doing?' : 'e.g. Book the dentist'} />

      <Section title="Day">
        <Tray>
          {[false, true].map((tm) => (
            <Option key={String(tm)} on={tomorrow === tm} onPress={() => setTomorrow(tm)} label={tm ? 'Tomorrow' : 'Today'} sub={dayLabel(tm ? addDays(today, 1) : today)} />
          ))}
        </Tray>
      </Section>

      {!more ? (
        <Pressable accessibilityRole="button" onPress={() => { tap(); setMore(true); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
          <Icon name="chevR" size={16} color={colors.textSecondary} />
          <Txt v="bodyMStrong" color={colors.textSecondary}>More options</Txt>
          <Txt v="caption" color={colors.textTertiary} style={{ flex: 1 }} numberOfLines={1}>Time, priority, category</Txt>
        </Pressable>
      ) : (
        <>
      <Section title="When" note="Optional">
        <Tray>
          {TIMES.map((x) => (
            <Option key={x.t} on={time === x.t} onPress={() => setTime(time === x.t ? undefined : x.t)} label={x.t} />
          ))}
        </Tray>
      </Section>

      <Section title="Priority">
        <Tray>
          {PRIORITIES.map((p) => (
            <Option key={p.id} on={priority === p.id} onPress={() => setPriority(p.id)} label={p.label} />
          ))}
        </Tray>
      </Section>

      <Section title="Category">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TASK_CATEGORIES.map((c) => {
            const on = category === c.id;
            return (
              <PressScale key={c.id} onPress={() => { tap(); setCategory(c.id); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={c.label} scaleTo={0.95}
                style={[{ flexBasis: '31%', flexGrow: 1, minWidth: 0, height: 56, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4,
                  borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder, backgroundColor: on ? colors.accent : colors.glassCard }]}>
                <Icon name={CATEGORY_ICONS[c.id]} size={17} color={on ? colors.textOnAccent : colors.textSecondary} strokeWidth={on ? 2.2 : 1.8} />
                <Label v="bodyS" center color={on ? colors.textOnAccent : colors.textPrimary} style={{ alignSelf: 'stretch', fontFamily: on ? fonts.semibold : fonts.medium }}>{c.label}</Label>
              </PressScale>
            );
          })}
        </View>
      </Section>
        </>
      )}

      <View style={{ gap: 12, marginTop: 4 }}>
        <Button label="Add to-do" onPress={save} disabled={!title.trim()} />
        <Txt v="caption" color={colors.textTertiary} center>To-dos show on Home under “Also today”. Everyday to-dos don’t earn XP; steps of a goal can.</Txt>
      </View>
    </ScrollView>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Row between>
        <Txt v="headingS">{title}</Txt>
        {note && <Label v="caption" color={colors.textTertiary} style={{ flexShrink: 1 }}>{note}</Label>}
      </Row>
      {children}
    </View>
  );
}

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

const KINDS: { id: string; label: string; icon: IconName; href?: string }[] = [
  { id: 'task', label: 'Task', icon: 'check' },
  { id: 'habit', label: 'Habit', icon: 'calendar', href: '/habit/new' },
  { id: 'goal', label: 'Goal', icon: 'target', href: '/goal/new' },
  { id: 'checkin', label: 'Check-in', icon: 'message', href: '/check-in' },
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
  const today = dateKey();

  // Close the sheet and land on Home, whichever tab it was opened from.
  const goHome = () => { if (router.canDismiss()) router.dismiss(); router.navigate('/'); };

  const save = () => {
    if (!title.trim()) return;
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
        {KINDS.map((k) => (
          <Pressable key={k.id} onPress={() => { tap(); if (k.href) router.replace(k.href as never); }}
            style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: k.id === 'task' ? colors.accentSoft : colors.bgElevated, borderWidth: 1, borderColor: k.id === 'task' ? colors.accent : colors.borderSubtle }}>
            <Icon name={k.icon} size={20} color={k.id === 'task' ? colors.accent : colors.textPrimary} />
            <Txt v="bodyS">{k.label}</Txt>
          </Pressable>
        ))}
      </Row>
      <Input label="Task" value={title} onChangeText={setTitle} placeholder={params.type === 'task' ? 'What needs doing today?' : 'e.g. Email the coach about Saturday'} />

      <Section title="Category">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TASK_CATEGORIES.map((c) => {
            const on = category === c.id;
            return (
              <PressScale key={c.id} onPress={() => { tap(); setCategory(c.id); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={c.label} scaleTo={0.95}
                style={[{ flexBasis: '31%', flexGrow: 1, minWidth: 0, height: 64, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4,
                  borderWidth: 1, borderColor: on ? colors.accent : colors.glassBorder, backgroundColor: on ? colors.accent : colors.glassCard }]}>
                <Icon name={CATEGORY_ICONS[c.id]} size={18} color={on ? colors.textOnAccent : colors.textSecondary} strokeWidth={on ? 2.2 : 1.8} />
                <Label v="bodyS" center color={on ? colors.textOnAccent : colors.textPrimary} style={{ alignSelf: 'stretch', fontFamily: on ? fonts.semibold : fonts.medium }}>{c.label}</Label>
              </PressScale>
            );
          })}
        </View>
      </Section>

      <Section title="Day">
        <Tray>
          {[false, true].map((tm) => (
            <Option key={String(tm)} on={tomorrow === tm} onPress={() => setTomorrow(tm)} label={tm ? 'Tomorrow' : 'Today'} sub={dayLabel(tm ? addDays(today, 1) : today)} />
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

      <Section title="When" note="Optional">
        <Tray>
          {TIMES.map((x) => (
            <Option key={x.t} on={time === x.t} onPress={() => setTime(time === x.t ? undefined : x.t)} label={x.t} />
          ))}
        </Tray>
      </Section>

      <View style={{ gap: 12, marginTop: 4 }}>
        <Button label="Add task" onPress={save} disabled={!title.trim()} />
        <Txt v="caption" color={colors.textTertiary} center>Everyday tasks don’t earn XP. Tasks linked to a goal can (up to 8 a day, not right after adding).</Txt>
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

import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AskLater } from '@/components/ask-later';
import { Icon } from '@/components/icon';
import { HabitRow } from '@/components/rows';
import { Button, Card, Chip, Input, Orb, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { PRACTICES } from '@/data/content';
import { dateKey, prettyDate } from '@/lib/dates';
import { isDone, isScheduled, useApp } from '@/store/app';
import { colors, pillarColors } from '@/theme';

// A calm, private space. Never ranked, never scored. XP only for doing a practice or reflecting.
export default function Spiritual() {
  const s = useApp();
  const faith = s.profile.faith ?? 'Not religious';
  const practices = PRACTICES[faith];
  const today = dateKey();
  const mine = s.habits.filter((h) => h.pillar === 'spirit');
  const [kind, setKind] = useState<'gratitude' | 'reflection'>('gratitude');
  const [text, setText] = useState('');
  const days30 = mine.length ? new Set(mine.flatMap((h) => (s.completions[h.id] ?? []).filter((d) => d >= dateKey(new Date(Date.now() - 29 * 86_400_000))))).size : 0;

  return (
    <Screen orbs={<Orb size={460} color={pillarColors.spirit} opacity={0.22} style={{ left: -60, top: -140 }} />}>
      <TopBar title="Spiritual growth" />
      {!s.profile.faith && <AskLater done="faithSetAt" title="Choose your tradition" sub="Optional · practices that fit you" icon="sparkles" href="/plan-details/faith" />}
      <Txt v="displayM">Better in character. Closer to God, according to your faith.</Txt>
      <Card style={{ gap: 6 }}>
        <Row gap={8}><Icon name="lock" size={14} color={colors.textSecondary} /><Txt v="hudS" color={colors.textSecondary}>PRIVATE · NEVER RANKED</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Nothing here is shared or compared. Points never measure faith; they only mark that you showed up.</Txt>
      </Card>

      <SectionHeader title="Today" action={faith} onAction={() => router.push('/settings')} />
      {mine.filter((h) => isScheduled(h, today)).map((h) => <HabitRow key={h.id} habit={h} done={isDone(s, h.id, today)} onToggle={() => s.toggleHabit(h.id)} />)}
      <Txt v="bodyS" color={colors.textSecondary}>Add a practice from your tradition:</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {practices.filter((p) => !mine.some((h) => h.title === p)).map((p) => (
          <Chip key={p} label={`+ ${p}`} onPress={() => s.addHabit({ title: p, pillar: 'spirit', icon: 'sparkles', difficulty: 'easy', days: p.includes('weekly') ? [5] : [0, 1, 2, 3, 4, 5, 6], time: '20:30', kind: 'build', private: true })} />
        ))}
      </Row>

      <Card>
        <Row between><Txt v="headingS">Last 30 days</Txt><Txt v="hudM">{days30} days</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Days you spent time on your practice. A gentle record for you alone.</Txt>
      </Card>

      <SectionHeader title="Journal" />
      <Row gap={8}>
        <Chip label="Gratitude" selected={kind === 'gratitude'} onPress={() => setKind('gratitude')} />
        <Chip label="Reflection" selected={kind === 'reflection'} onPress={() => setKind('reflection')} />
      </Row>
      <Input label={kind === 'gratitude' ? 'Three things I’m grateful for' : 'What did I learn about myself today?'} value={text} onChangeText={setText} multiline placeholder={kind === 'gratitude' ? '1. My mother’s call\n2. A good workout\n3. Quiet morning' : 'I was patient when…'} />
      <Button label="Save privately" kind="secondary" disabled={!text.trim()} onPress={() => { s.addReflection({ kind, text: text.trim() }); setText(''); }} />
      <View style={{ gap: 8 }}>
        {s.reflections.slice(0, 5).map((r) => (
          <Card key={r.id} style={{ gap: 4, paddingVertical: 12 }}>
            <Txt v="hudS" color={colors.textTertiary}>{r.kind.toUpperCase()} · {prettyDate(r.date)}</Txt>
            <Txt v="bodyM" color={colors.textSecondary}>{r.text}</Txt>
          </Card>
        ))}
      </View>
      <Txt v="caption" color={colors.textTertiary} center>For questions of religious practice or interpretation, please ask a qualified scholar or leader in your tradition.</Txt>
    </Screen>
  );
}

import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Chip, IconButton, Input, Row, Screen, TopBar, Txt } from '@/components/ui';
import { AREAS } from '@/data/content';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { FREE_LIMITS } from '@/lib/xp';
import { useApp } from '@/store/app';
import { colors } from '@/theme';
import { track } from '@/lib/telemetry';

const DEADLINES = [{ label: '30 days', d: 30 }, { label: '60 days', d: 60 }, { label: '90 days', d: 90 }, { label: '6 months', d: 182 }, { label: '1 year', d: 365 }];

export default function NewGoal() {
  const addGoal = useApp((s) => s.addGoal);
  const atLimit = useApp((s) => !s.profile.premium && s.goals.filter((g) => !g.completedAt).length >= FREE_LIMITS.goals);
  const [title, setTitle] = useState('');
  const [why, setWhy] = useState('');
  const [areaId, setAreaId] = useState(AREAS[0].id);
  const [days, setDays] = useState(90);
  const [milestones, setMilestones] = useState<string[]>(['', '', '']);
  const area = AREAS.find((a) => a.id === areaId)!;
  const valid = title.trim() && milestones.some((m) => m.trim());

  const save = () => {
    if (atLimit) { router.push('/premium?feature=limits'); return; }
    if (!valid) return;
    track('goal_created');
    const id = addGoal({
      title: title.trim(), why: why.trim() || undefined, pillar: area.pillar, term: days <= 90 ? 'short' : 'long', deadline: addDays(dateKey(), days),
      milestones: milestones.filter((m) => m.trim()).map((m, i) => ({ id: `${Date.now()}-${i}`, title: m.trim(), done: false })),
    });
    router.replace(`/goal/${id}`);
  };

  return (
    <Screen footer={<Button label={atLimit ? `Free plan: ${FREE_LIMITS.goals} active goals · see Premium` : 'Create goal'} onPress={save} disabled={!atLimit && !valid} />}>
      <TopBar title="New goal" />
      <Input label="Goal" value={title} onChangeText={setTitle} placeholder="Run a 5K under 30 minutes" />
      <Input label="Why it matters to you" value={why} onChangeText={setWhy} placeholder="I want energy to play with my kids" />
      <Txt v="bodyS" color={colors.textSecondary}>Area</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{AREAS.map((a) => <Chip key={a.id} label={a.name} selected={areaId === a.id} onPress={() => setAreaId(a.id)} />)}</Row>
      <Txt v="bodyS" color={colors.textSecondary}>Deadline · {prettyDate(addDays(dateKey(), days))}</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{DEADLINES.map((x) => <Chip key={x.d} label={x.label} selected={days === x.d} onPress={() => setDays(x.d)} />)}</Row>

      <Row between><Txt v="headingS">Milestones</Txt><Txt v="bodyS" color={colors.textTertiary}>+50 XP each</Txt></Row>
      <View style={{ gap: 10 }}>
        {milestones.map((m, i) => (
          <Row key={i} gap={8}>
            <View style={{ flex: 1 }}><Input label={`Step ${i + 1}`} value={m} onChangeText={(t) => setMilestones(milestones.map((x, j) => (j === i ? t : x)))} placeholder={['Run 2K without stopping', 'Run 5K at any pace', '5K under 30 min'][i] ?? 'Next step'} /></View>
            {milestones.length > 1 && <View style={{ marginTop: 24 }}><IconButton icon="x" label="Remove step" onPress={() => setMilestones(milestones.filter((_, j) => j !== i))} /></View>}
          </Row>
        ))}
        {milestones.length < 6 && <Button label="Add a step" kind="ghost" icon="plus" onPress={() => setMilestones([...milestones, ''])} />}
      </View>
      <Card>
        <Row gap={8}><Icon name="sparkles" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>WHY IT WORKS</Txt></Row>
        <Txt v="bodyM" color={colors.textSecondary}>Specific goals with clear checkpoints are easier to act on than “get fit”. Each step should be something you could finish in 1–4 weeks.</Txt>
      </Card>
    </Screen>
  );
}

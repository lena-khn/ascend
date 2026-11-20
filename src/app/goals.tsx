import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ProgressBar } from '@/components/rpg';
import { Button, Card, Chip, Empty, IconTile, Row, Screen, TopBar, Txt } from '@/components/ui';
import { AREAS } from '@/data/content';
import { daysBetween, dateKey, prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors, pillarColors } from '@/theme';

export default function Goals() {
  const goals = useApp((s) => s.goals);
  const [term, setTerm] = useState<'all' | 'short' | 'long' | 'done'>('all');
  const list = goals.filter((g) => (term === 'done' ? !!g.completedAt : !g.completedAt && (term === 'all' || g.term === term)));

  return (
    <Screen>
      <TopBar title="" />
      <Row between>
        <Txt v="displayM">Goals</Txt>
        <Button label="New goal" icon="plus" kind="secondary" style={{ height: 40, paddingHorizontal: 16 }} onPress={() => router.push('/goal/new')} />
      </Row>
      <Txt v="bodyM" color={colors.textSecondary}>Goals break into milestones, milestones into daily tasks and habits.</Txt>
      <Row gap={8}>
        {(['all', 'short', 'long', 'done'] as const).map((t) => <Chip key={t} label={t === 'all' ? 'All' : t === 'short' ? 'Short-term' : t === 'long' ? 'Long-term' : 'Done'} selected={term === t} onPress={() => setTerm(t)} />)}
      </Row>
      {list.length === 0 ? (
        <Empty icon="target" title={term === 'done' ? 'No finished goals yet' : 'Set your first goal'} body="Pick something that matters in the next 30–90 days. We’ll help you break it into steps." action="Create a goal" onAction={() => router.push('/goal/new')} />
      ) : (
        <View style={{ gap: 10 }}>
          {list.map((g) => {
            const done = g.milestones.filter((m) => m.done).length;
            const pct = done / Math.max(1, g.milestones.length);
            const left = daysBetween(dateKey(), g.deadline);
            const area = AREAS.find((a) => a.pillar === g.pillar);
            return (
              <Card key={g.id} onPress={() => router.push(`/goal/${g.id}`)}>
                <Row>
                  <IconTile icon={area?.icon ?? 'target'} color={pillarColors[g.pillar]} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt v="headingS">{g.title}</Txt>
                    <Txt v="bodyS" color={colors.textTertiary}>{g.term === 'short' ? 'Short-term' : 'Long-term'} · {g.completedAt ? 'Completed' : left >= 0 ? `${left} days left · ${prettyDate(g.deadline)}` : 'Past deadline — adjust it?'}</Txt>
                  </View>
                  <Txt v="hudM">{Math.round(pct * 100)}%</Txt>
                </Row>
                <ProgressBar progress={pct} height={6} color={pillarColors[g.pillar]} />
                <Txt v="bodyS" color={colors.textSecondary}>{done} of {g.milestones.length} milestones</Txt>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

import { router } from 'expo-router';
import { View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Button, Card, Empty, IconTile, Row, Screen, SectionHeader, Txt } from '@/components/ui';
import { lastDays } from '@/lib/dates';
import { isDone, isScheduled, useApp } from '@/store/app';
import { colors } from '@/theme';

const LINKS: { icon: IconName; title: string; sub: string; href: string }[] = [
  { icon: 'calendar', title: 'Habits & routines', sub: 'Every daily action, history, reminders', href: '/habits' },
  { icon: 'target', title: 'Goals', sub: 'Long and short term, with milestones', href: '/goals' },
  { icon: 'dumbbell', title: 'Training', sub: 'Your program, skills, personal records', href: '/training' },
  { icon: 'book', title: 'Reading & learning', sub: 'Books picked for your goals', href: '/reading' },
  { icon: 'smile', title: 'Glow-up', sub: 'Skin, hair, style, posture — private', href: '/glowup' },
  { icon: 'clock', title: 'Timers', sub: 'Workout, rest, Tabata, focus, breathing', href: '/timer' },
  { icon: 'flag', title: 'Daily planner', sub: 'Tasks and priorities', href: '/planner' },
  { icon: 'sparkles', title: 'Spiritual growth', sub: 'Private, never ranked', href: '/spiritual' },
];

export default function PlanTab() {
  const s = useApp();
  const week = lastDays(7);
  return (
    <Screen tabs>
      <Txt v="displayM">Your plan</Txt>
      {!s.plan ? (
        <Empty icon="target" title="Get a plan made for you" body="Answer a few questions and we’ll build goals, workouts, reading and daily missions around your time." action="Build my plan" onAction={() => router.push('/about')} />
      ) : (
        <View style={{ gap: 10 }}>
          {s.plan.sections.filter((x) => x.status === 'accepted').map((sec) => {
            const habits = s.habits.filter((h) => sec.actions.some((a) => a.id === h.mission));
            const planned = habits.reduce((n, h) => n + week.filter((d) => isScheduled(h, d)).length, 0);
            const done = habits.reduce((n, h) => n + week.filter((d) => isDone(s, h.id, d)).length, 0);
            return (
              <Card key={sec.id} onPress={() => router.push('/your-plan')} style={{ gap: 10 }}>
                <Row between><Txt v="hudS" color={colors.accentLight}>{sec.title.toUpperCase()}</Txt><Txt v="hudS" color={colors.textSecondary}>{done}/{planned} THIS WEEK</Txt></Row>
                <Txt v="headingS">{sec.objective}</Txt>
                <ProgressBar progress={planned ? done / planned : 0} height={6} />
              </Card>
            );
          })}
          <Button label="Review or regenerate plan" kind="secondary" icon="refresh" onPress={() => router.push('/your-plan')} />
        </View>
      )}
      <SectionHeader title="Everything in your plan" />
      <View style={{ gap: 8 }}>
        {LINKS.map((l) => (
          <Card key={l.href} onPress={() => router.push(l.href as never)} style={{ paddingVertical: 12 }}>
            <Row>
              <IconTile icon={l.icon} color={colors.accentLight} />
              <View style={{ flex: 1, gap: 2 }}><Txt v="headingS">{l.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{l.sub}</Txt></View>
              <Icon name="chevR" size={18} color={colors.textTertiary} />
            </Row>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

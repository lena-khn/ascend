import { router } from 'expo-router';
import { View } from 'react-native';

import { AskLater } from '@/components/ask-later';
import { Icon } from '@/components/icon';
import { Button, Card, Empty, IconTile, Pill, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { SKILLS, skillUnlocked } from '@/data/skills';
import { exerciseById, PROGRAMS } from '@/data/training';
import { prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function Training() {
  const s = useApp();
  const program = s.plan?.sections.find((x) => x.id === 'physical')?.program ?? PROGRAMS[0];
  const prs = Object.entries(s.prs).filter(([id]) => id !== 'plank');
  return (
    <Screen footer={<Button label="Start today’s workout" icon="dumbbell" onPress={() => router.push('/workout')} />}>
      <TopBar title="Training" />
      <AskLater done="trainingSetAt" title="Home or gym?" sub="30 seconds · fits your workouts to you" icon="dumbbell" href="/plan-details/training" />
      <Card accent={colors.accent}>
        <Txt v="hudS" color={colors.accentLight}>YOUR PROGRAM</Txt>
        <Txt v="headingL">{program.name}</Txt>
        <Row gap={6}><Pill label={`${program.perWeek}×/WEEK`} /><Pill label={`${program.minutes} MIN`} /><Pill label={program.level.toUpperCase()} /></Row>
        <Txt v="bodyS" color={colors.textSecondary}>{program.progression}</Txt>
      </Card>
      {program.days.map((d) => (
        <Card key={d.id} onPress={() => router.push(`/workout?day=${d.id}`)}>
          <Row between><Txt v="headingS">{d.name}</Txt><Icon name="chevR" size={18} color={colors.textTertiary} /></Row>
          {d.blocks.map((b) => <Row key={b.exercise} between><Txt v="bodyS" color={colors.textSecondary}>{exerciseById(b.exercise).name}</Txt><Txt v="hudS" color={colors.textTertiary}>{b.sets} × {b.reps}</Txt></Row>)}
        </Card>
      ))}
      <Button label="Timers: rest, intervals, Tabata, plank" kind="secondary" icon="clock" onPress={() => router.push('/timer')} />

      <SectionHeader title="Skill progressions" />
      <View style={{ gap: 8 }}>
        {SKILLS.map((sk) => {
          const open = skillUnlocked(sk, s.skills);
          const step = s.skills[sk.id] ?? 0;
          return (
            <Card key={sk.id} onPress={() => router.push(`/skill/${sk.id}` as never)} style={{ paddingVertical: 12, opacity: open ? 1 : 0.6 }}>
              <Row>
                <IconTile icon={open ? 'bolt' : 'lock'} color={open ? colors.accentLight : colors.textTertiary} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="headingS">{sk.name}</Txt>
                  <Txt v="bodyS" color={colors.textTertiary}>{open ? `Step ${Math.min(step + 1, sk.steps.length)} of ${sk.steps.length}: ${sk.steps[Math.min(step, sk.steps.length - 1)].name}` : `Locked · ${sk.requires?.map((r) => `${SKILLS.find((x) => x.id === r.skill)?.name} step ${r.step}`).join(', ')}`}</Txt>
                </View>
                <Pill label={sk.level.toUpperCase()} />
              </Row>
            </Card>
          );
        })}
      </View>

      <SectionHeader title="Personal records" />
      {prs.length === 0 && s.prs['plank'] === undefined ? <Empty icon="trophy" title="No records yet" body="Log a workout or try the push-up test in Timers." /> : (
        <Card style={{ gap: 6 }}>
          {s.prs['plank'] !== undefined && <Row between><Txt v="bodyM">Plank hold</Txt><Txt v="hudM">{s.prs['plank']} s</Txt></Row>}
          {prs.map(([id, v]) => <Row key={id} between><Txt v="bodyM">{exerciseById(id)?.name ?? id}</Txt><Txt v="hudM">{v}</Txt></Row>)}
        </Card>
      )}

      <SectionHeader title="History" />
      {s.workouts.slice(0, 8).map((w) => (
        <Row key={w.id} between><Txt v="bodyM">{w.title}</Txt><Txt v="bodyS" color={colors.textTertiary}>{prettyDate(w.date)} · {w.minutes} min</Txt></Row>
      ))}
      {s.workouts.length === 0 && <Txt v="bodyS" color={colors.textTertiary}>Your finished workouts will show here.</Txt>}
    </Screen>
  );
}

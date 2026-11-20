import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Chip, Input, Row, Screen, TopBar, Txt } from '@/components/ui';
import { AREAS, PATHS } from '@/data/content';
import { FREE_LIMITS, XP, type Difficulty } from '@/lib/xp';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const TIMES = ['06:30', '07:00', '08:00', '12:00', '18:00', '20:00', '21:00', '22:30'];

export default function NewHabit() {
  const addHabit = useApp((s) => s.addHabit);
  const routines = useApp((s) => s.routines);
  const atLimit = useApp((s) => !s.profile.premium && s.habits.length >= FREE_LIMITS.habits);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'build' | 'break'>('build');
  const [areaId, setAreaId] = useState(AREAS[0].id);
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [days, setDays] = useState([1, 2, 3, 4, 5]);
  const [time, setTime] = useState('07:00');
  const [cue, setCue] = useState('');
  const [routineId, setRoutineId] = useState<string | undefined>();
  const area = AREAS.find((a) => a.id === areaId)!;
  const tip = PATHS.find((p) => p.pillar === area.pillar)?.science;

  const save = () => {
    if (atLimit) { router.push('/premium?feature=limits'); return; }
    if (!title.trim() || !days.length) return;
    const id = addHabit({ title: title.trim(), kind, pillar: area.pillar, icon: area.icon, difficulty, days: [...days].sort(), time, why: cue.trim() || undefined, routineId, private: area.id === 'spiritual' });
    if (routineId) {
      const r = routines.find((x) => x.id === routineId);
      if (r) useApp.setState((s) => ({ routines: s.routines.map((x) => (x.id === r.id ? { ...x, habitIds: [...x.habitIds, id] } : x)) }));
    }
    router.back();
  };

  return (
    <Screen footer={<Button label={atLimit ? `Free plan: ${FREE_LIMITS.habits} habits · see Premium` : 'Create habit'} onPress={save} disabled={!atLimit && (!title.trim() || !days.length)} />}>
      <TopBar title="New habit" />
      <Row gap={8}>
        <Chip label="Build a habit" selected={kind === 'build'} onPress={() => setKind('build')} />
        <Chip label="Break a habit" selected={kind === 'break'} onPress={() => setKind('break')} />
      </Row>
      <Input label={kind === 'build' ? 'Habit' : 'Habit to reduce'} value={title} onChangeText={setTitle} placeholder={kind === 'build' ? 'Read 10 pages' : 'Scrolling after 10 PM'} />
      <Input label="When and where (your cue)" value={cue} onChangeText={setCue} placeholder={kind === 'build' ? 'After coffee, at my desk' : 'Phone charges outside the bedroom'} />

      <Txt v="bodyS" color={colors.textSecondary}>Area</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {AREAS.map((a) => <Chip key={a.id} label={a.name} selected={areaId === a.id} onPress={() => setAreaId(a.id)} />)}
      </Row>

      <Txt v="bodyS" color={colors.textSecondary}>Days</Txt>
      <Row between>
        {DAYS.map((d, i) => <Chip key={i} label={d} selected={days.includes(i)} onPress={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])} />)}
      </Row>

      <Txt v="bodyS" color={colors.textSecondary}>Time</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {TIMES.map((t) => <Chip key={t} label={t} selected={time === t} onPress={() => setTime(t)} />)}
      </Row>

      <Txt v="bodyS" color={colors.textSecondary}>Effort</Txt>
      <Row gap={8}>
        {(['easy', 'medium', 'hard'] as const).map((d) => <Chip key={d} label={`${d[0].toUpperCase()}${d.slice(1)} · +${XP.habit[d]} XP`} selected={difficulty === d} onPress={() => setDifficulty(d)} />)}
      </Row>

      {routines.length > 0 && (
        <>
          <Txt v="bodyS" color={colors.textSecondary}>Add to a routine</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <Chip label="None" selected={!routineId} onPress={() => setRoutineId(undefined)} />
            {routines.map((r) => <Chip key={r.id} label={r.name} selected={routineId === r.id} onPress={() => setRoutineId(r.id)} />)}
          </Row>
        </>
      )}
      {routines.length === 0 && <Button label="Create a routine first" kind="ghost" onPress={() => router.push('/routine/new')} />}

      {tip && (
        <Card>
          <Row gap={8}><Icon name="sparkles" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>WHY IT WORKS</Txt></Row>
          <Txt v="bodyM" color={colors.textSecondary}>{kind === 'break' ? 'It’s easier to cut a habit by making it harder to start (add friction) and swapping in a better action at the same cue.' : tip}</Txt>
        </Card>
      )}
      <View style={{ height: 8 }} />
    </Screen>
  );
}

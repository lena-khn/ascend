import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { BigTimer, fmt, useTimer } from '@/components/timer';
import { Button, Card, Chip, Row, Screen, success, tap, TopBar, Txt } from '@/components/ui';
import { exerciseById, PROGRAMS } from '@/data/training';
import { dateKey } from '@/lib/dates';
import { useApp, type WorkoutSet } from '@/store/app';
import { colors, radius, type } from '@/theme';

const now = () => Date.now();
const minutesSince = (t: number) => Math.max(1, Math.round((now() - t) / 60000));

/** Guided workout: one exercise at a time, log each set, rest timer between sets. */
export default function Workout() {
  const { day: dayParam } = useLocalSearchParams<{ day?: string }>();
  const s = useApp();
  const program = s.plan?.sections.find((x) => x.id === 'physical')?.program ?? PROGRAMS[0];
  const done = s.workouts.filter((w) => w.programId === program.id).length;
  const day = program.days.find((d) => d.id === dayParam) ?? program.days[done % program.days.length];
  const [i, setI] = useState(0);
  const [setNo, setSetNo] = useState(1);
  const [reps, setReps] = useState('');
  const [weight, setWeight] = useState('');
  const [log, setLog] = useState<WorkoutSet[]>([]);
  const [resting, setResting] = useState(false);
  const [started] = useState(now);
  const block = day.blocks[i];
  const ex = exerciseById(block?.exercise ?? '');
  const timed = block ? /min|s$/.test(block.reps) && !/rep/.test(block.reps) : false;
  const rest = useTimer(block?.rest ?? 60, () => setResting(false));
  const isFinished = i >= day.blocks.length;
  const trainedToday = s.workouts.some((w) => w.date === dateKey());
  const last = s.workouts.find((w) => w.sets.some((x) => x.exercise === block?.exercise))?.sets.filter((x) => x.exercise === block?.exercise);

  const logSet = () => {
    const r = timed ? 1 : parseInt(reps, 10);
    if (!timed && !r) return;
    success();
    setLog([...log, { exercise: block.exercise, reps: r, weight: weight ? parseFloat(weight) : undefined }]);
    if (setNo >= block.sets) { setI(i + 1); setSetNo(1); setReps(''); } else { setSetNo(setNo + 1); if (block.rest) { setResting(true); rest.reset(); rest.start(); } }
  };

  const finish = () => {
    s.logWorkout({ title: `${day.name} · ${program.name}`, programId: program.id, sets: log, minutes: minutesSince(started) });
    router.replace('/');
  };

  if (isFinished) {
    return (
      <Screen footer={<Button label={trainedToday ? 'Save workout' : 'Finish workout'} onPress={finish} />}>
        <TopBar title="" />
        <Txt v="displayL">Workout complete.</Txt>
        <Txt v="bodyL" color={colors.textSecondary}>{log.length} sets logged. Eat, drink water, and sleep well — that’s when you get stronger.</Txt>
        <Card style={{ gap: 6 }}>
          {day.blocks.map((b) => {
            const sets = log.filter((x) => x.exercise === b.exercise);
            return <Row key={b.exercise} between><Txt v="bodyM">{exerciseById(b.exercise).name}</Txt><Txt v="hudS" color={colors.textSecondary}>{sets.map((x) => (x.weight ? `${x.reps}×${x.weight}` : x.reps)).join(' · ') || '—'}</Txt></Row>;
          })}
        </Card>
      </Screen>
    );
  }

  return (
    <Screen footer={resting ? <Button label="Skip rest" kind="secondary" onPress={() => { rest.reset(); setResting(false); }} /> : <Button label={timed ? 'Done' : `Log set ${setNo} of ${block.sets}`} onPress={logSet} disabled={!timed && !reps} />}>
      <TopBar title={day.name} right={<Pressable accessibilityLabel="Exercise details" onPress={() => router.push(`/exercise/${ex.id}` as never)} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="eye" size={20} /></Pressable>} />
      <Row gap={6}>{day.blocks.map((b, k) => <View key={b.exercise} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: k < i ? colors.accent : k === i ? colors.accentLight : colors.bgRaised }} />)}</Row>
      <Txt v="hudS" color={colors.textTertiary}>EXERCISE {i + 1} OF {day.blocks.length} · {ex.muscles.toUpperCase()}</Txt>
      <Txt v="displayM">{ex.name}</Txt>
      {resting ? (
        <BigTimer value={fmt(rest.left)} progress={rest.progress} label="REST" />
      ) : (
        <>
          <Card style={{ gap: 6 }}>
            <Row between><Txt v="headingS">Set {setNo} of {block.sets}</Txt><Txt v="hudM" color={colors.accentLight}>{block.reps}</Txt></Row>
            {ex.cues.map((c) => <Row key={c} gap={8}><Icon name="check" size={14} color={colors.accentLight} /><Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{c}</Txt></Row>)}
            {ex.easier && <Txt v="bodyS" color={colors.textTertiary}>Too hard? {ex.easier}.</Txt>}
            {last && <Txt v="bodyS" color={colors.textTertiary}>Last time: {last.map((x) => (x.weight ? `${x.reps}×${x.weight}` : x.reps)).join(' · ')}</Txt>}
          </Card>
          {!timed && (
            <Row gap={10}>
              <View style={{ flex: 1, gap: 6 }}><Txt v="bodyS" color={colors.textSecondary}>Reps</Txt><TextInput maxFontSizeMultiplier={1.3} value={reps} onChangeText={setReps} keyboardType="number-pad" placeholder="10" placeholderTextColor={colors.textTertiary} style={[type.hudL, { color: colors.textPrimary, backgroundColor: colors.bgSurface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderStrong, padding: 12, textAlign: 'center' }]} /></View>
              {!ex.equipment.includes('none') && <View style={{ flex: 1, gap: 6 }}><Txt v="bodyS" color={colors.textSecondary}>Weight (kg)</Txt><TextInput maxFontSizeMultiplier={1.3} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="—" placeholderTextColor={colors.textTertiary} style={[type.hudL, { color: colors.textPrimary, backgroundColor: colors.bgSurface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderStrong, padding: 12, textAlign: 'center' }]} /></View>}
            </Row>
          )}
          {!timed && <Row gap={8}>{[5, 8, 10, 12, 15].map((n) => <Chip key={n} label={`${n}`} selected={reps === String(n)} onPress={() => { tap(); setReps(String(n)); }} />)}</Row>}
          <Txt v="caption" color={colors.textTertiary}>Leave 1–3 reps in the tank. Stop the set if anything hurts.</Txt>
        </>
      )}
    </Screen>
  );
}

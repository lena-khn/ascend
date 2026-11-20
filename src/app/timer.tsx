import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { BigTimer, buzz, fmt, useTimer } from '@/components/timer';
import { Button, Card, Chip, Row, Screen, success, TopBar, Txt } from '@/components/ui';
import { useApp } from '@/store/app';
import { colors, radius } from '@/theme';

type Mode = 'challenge' | 'rest' | 'interval' | 'tabata' | 'plank' | 'pushups' | 'focus' | 'breathing';
const MODES: { id: Mode; label: string }[] = [
  { id: 'challenge', label: 'Quick challenge' }, { id: 'rest', label: 'Rest' }, { id: 'interval', label: 'Intervals' }, { id: 'tabata', label: 'Tabata' },
  { id: 'plank', label: 'Plank hold' }, { id: 'pushups', label: 'Push-up test' }, { id: 'focus', label: 'Focus' }, { id: 'breathing', label: 'Breathing' },
];

type SeqStep = { name: string; kind: 'reps' | 'time'; value: number; rest?: boolean };

/** Runs a list of steps: rep steps wait for "Done", time steps count down. */
function Sequence({ steps, onFinish }: { steps: SeqStep[]; onFinish: () => void }) {
  const [i, setI] = useState(-1);
  const step = steps[i];
  const next = () => { buzz(); if (i + 1 >= steps.length) { setI(steps.length); onFinish(); } else setI(i + 1); };
  const t = useTimer(step?.kind === 'time' ? step.value : 0, next);
  useEffect(() => { if (step?.kind === 'time') { t.reset(); t.start(); } }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  if (i < 0) return (
    <View style={{ gap: 12 }}>
      {steps.map((s, k) => <Row key={k} between><Txt v="bodyM" color={s.rest ? colors.textTertiary : colors.textPrimary}>{s.name}</Txt><Txt v="hudS" color={colors.textSecondary}>{s.kind === 'reps' ? `${s.value} reps` : `${s.value} s`}</Txt></Row>)}
      <Button label="Start" onPress={() => setI(0)} />
    </View>
  );
  if (i >= steps.length) return <Txt v="headingL" center>Done. Nice work.</Txt>;
  return (
    <View style={{ gap: 18, alignItems: 'stretch' }}>
      <Txt v="hudS" color={colors.textTertiary} center>STEP {i + 1} OF {steps.length}{steps[i + 1] ? ` · NEXT: ${steps[i + 1].name.toUpperCase()}` : ''}</Txt>
      <Txt v="displayM" center>{step.name}</Txt>
      {step.kind === 'time' ? (
        <>
          <BigTimer value={fmt(t.left)} progress={t.progress} label={step.rest ? 'REST' : 'HOLD'} color={step.rest ? colors.textTertiary : undefined} />
          <Row gap={10}>
            <Button label={t.running ? 'Pause' : 'Resume'} kind="secondary" style={{ flex: 1 }} onPress={t.running ? t.pause : t.start} />
            <Button label="Skip" kind="ghost" style={{ flex: 1 }} onPress={next} />
          </Row>
        </>
      ) : (
        <>
          <BigTimer value={String(step.value)} progress={0} label="REPS" />
          <Button label="Done" onPress={next} />
        </>
      )}
    </View>
  );
}

function Breathing({ onFinish }: { onFinish: () => void }) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(0.6);
  const t = useTimer(180, onFinish);
  useEffect(() => {
    if (!t.running || reduce) return;
    scale.value = withRepeat(withSequence(withTiming(1, { duration: 4000, easing: Easing.inOut(Easing.quad) }), withTiming(0.6, { duration: 6000, easing: Easing.inOut(Easing.quad) })), -1);
  }, [t.running, reduce, scale]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const phase = Math.floor(t.elapsed) % 10 < 4 ? 'Breathe in' : 'Breathe out';
  return (
    <View style={{ alignItems: 'center', gap: 24 }}>
      <View style={{ width: 240, height: 240, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ width: 240, height: 240, borderRadius: 120, backgroundColor: colors.accentSoft, borderWidth: 2, borderColor: colors.accent, position: 'absolute' }, st]} />
        <Txt v="headingL">{t.running ? phase : 'Ready'}</Txt>
        <Txt v="hudS" color={colors.textSecondary}>{fmt(t.left)}</Txt>
      </View>
      <Txt v="bodyS" color={colors.textSecondary} center>In for 4 seconds, out for 6. Longer out-breaths help your body settle.</Txt>
      <Button label={t.running ? 'Pause' : 'Start'} onPress={t.running ? t.pause : t.start} style={{ alignSelf: 'stretch' }} />
    </View>
  );
}

export default function TimerScreen() {
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const s = useApp();
  const [mode, setMode] = useState<Mode>(params.mode ?? 'challenge');
  const [reps, setReps] = useState(10);
  const [restLen, setRestLen] = useState(60);
  const [rounds, setRounds] = useState(6);
  const [focusLen, setFocusLen] = useState(25);
  const [key, setKey] = useState(0);
  const [pushCount, setPushCount] = useState(0);

  const challenge: SeqStep[] = useMemo(() => [
    { name: 'Push-ups', kind: 'reps', value: reps }, { name: 'Rest', kind: 'time', value: 30, rest: true },
    { name: 'Squats', kind: 'reps', value: reps }, { name: 'Rest', kind: 'time', value: 30, rest: true },
    { name: 'Plank', kind: 'time', value: Math.round(reps * 2) },
  ], [reps]);
  const interval: SeqStep[] = useMemo(() => Array.from({ length: rounds }, (_, k) => [{ name: `Work ${k + 1}`, kind: 'time' as const, value: 30 }, { name: 'Easy', kind: 'time' as const, value: 90, rest: true }]).flat(), [rounds]);
  const tabata: SeqStep[] = useMemo(() => Array.from({ length: 8 }, (_, k) => [{ name: `Round ${k + 1}`, kind: 'time' as const, value: 20 }, { name: 'Rest', kind: 'time' as const, value: 10, rest: true }]).flat(), []);

  const rest = useTimer(restLen);
  const plank = useTimer(0);
  const push = useTimer(60, () => { if (pushCount > 0) s.logWorkout({ title: 'Push-up test', sets: [{ exercise: 'pushup', reps: pushCount }], minutes: 1 }); });
  const focus = useTimer(focusLen * 60, () => { success(); s.logFocus(focusLen, 'focus'); });

  const finishWorkout = (title: string, minutes: number) => { success(); s.logWorkout({ title, sets: title === 'Quick challenge' ? [{ exercise: 'pushup', reps }, { exercise: 'squat-bw', reps }] : [], minutes }); };

  return (
    <Screen>
      <TopBar title="Timers" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {MODES.map((m) => <Chip key={m.id} label={m.label} selected={mode === m.id} onPress={() => { setMode(m.id); setKey((k) => k + 1); }} />)}
      </ScrollView>

      {mode === 'challenge' && (
        <Card key={key} style={{ gap: 16 }}>
          <Txt v="hudS" color={colors.accentLight}>TODAY’S QUICK CHALLENGE</Txt>
          <Row gap={8}>{[5, 10, 15, 20].map((n) => <Chip key={n} label={`${n} reps`} selected={reps === n} onPress={() => { setReps(n); setKey((k) => k + 1); }} />)}</Row>
          <Sequence steps={challenge} onFinish={() => finishWorkout('Quick challenge', 4)} />
        </Card>
      )}

      {mode === 'rest' && (
        <Card style={{ gap: 16 }}>
          <Row gap={8}>{[30, 60, 90, 120, 180].map((n) => <Chip key={n} label={`${n}s`} selected={restLen === n} onPress={() => { setRestLen(n); rest.reset(); }} />)}</Row>
          <BigTimer value={fmt(rest.left)} progress={rest.progress} label="REST" />
          <Row gap={10}><Button label={rest.running ? 'Pause' : rest.elapsed ? 'Resume' : 'Start'} style={{ flex: 1 }} onPress={rest.running ? rest.pause : rest.start} /><Button label="Reset" kind="secondary" style={{ flex: 1 }} onPress={rest.reset} /></Row>
        </Card>
      )}

      {mode === 'interval' && (
        <Card key={key} style={{ gap: 16 }}>
          <Txt v="bodyS" color={colors.textSecondary}>30 s hard, 90 s easy. Warm up for 5 minutes first.</Txt>
          <Row gap={8}>{[4, 6, 8].map((n) => <Chip key={n} label={`${n} rounds`} selected={rounds === n} onPress={() => { setRounds(n); setKey((k) => k + 1); }} />)}</Row>
          <Sequence steps={interval} onFinish={() => finishWorkout('Intervals', rounds * 2)} />
        </Card>
      )}

      {mode === 'tabata' && (
        <Card key={key} style={{ gap: 16 }}>
          <Txt v="bodyS" color={colors.textSecondary}>8 rounds of 20 s work, 10 s rest. Pick a simple move: squats, mountain climbers, jumping jacks.</Txt>
          <Sequence steps={tabata} onFinish={() => finishWorkout('Tabata', 4)} />
        </Card>
      )}

      {mode === 'plank' && (
        <Card style={{ gap: 16 }}>
          <BigTimer value={fmt(plank.left)} progress={Math.min(1, plank.elapsed / Math.max(30, s.prs['plank'] ?? 30))} label={`BEST ${fmt(s.prs['plank'] ?? 0)}`} />
          <Row gap={10}>
            <Button label={plank.running ? 'Stop' : 'Start hold'} style={{ flex: 1 }} onPress={() => { if (plank.running) { plank.pause(); s.logWorkout({ title: 'Plank hold', sets: [{ exercise: 'plank', reps: Math.floor(plank.elapsed) }], minutes: 1 }); } else { plank.reset(); plank.start(); } }} />
          </Row>
          <Txt v="caption" color={colors.textTertiary} center>Stop when your form breaks: hips sag or rise.</Txt>
        </Card>
      )}

      {mode === 'pushups' && (
        <Card style={{ gap: 16 }}>
          <Txt v="bodyS" color={colors.textSecondary}>As many good push-ups as you can in 60 seconds. Tap the circle for each rep.</Txt>
          <Pressable disabled={!push.running} onPress={() => setPushCount((c) => c + 1)} style={{ alignItems: 'center' }} accessibilityLabel="Add one rep">
            <BigTimer value={String(pushCount)} progress={push.progress} label={push.running ? fmt(push.left) : `BEST ${s.prs['pushup'] ?? 0}`} />
          </Pressable>
          <Button label={push.running ? 'Running…' : 'Start 60 s'} disabled={push.running} onPress={() => { setPushCount(0); push.reset(); push.start(); }} />
        </Card>
      )}

      {mode === 'focus' && (
        <Card style={{ gap: 16 }}>
          <Row gap={8}>{[15, 25, 50].map((n) => <Chip key={n} label={`${n} min`} selected={focusLen === n} onPress={() => { setFocusLen(n); focus.reset(); }} />)}</Row>
          <BigTimer value={fmt(focus.left)} progress={focus.progress} label="FOCUS" />
          <Row gap={10}><Button label={focus.running ? 'Pause' : focus.elapsed ? 'Resume' : 'Start'} style={{ flex: 1 }} onPress={focus.running ? focus.pause : focus.start} /><Button label="End early" kind="secondary" style={{ flex: 1 }} onPress={() => { const m = Math.floor(focus.elapsed / 60); if (m > 0) s.logFocus(m, 'focus'); focus.reset(); }} /></Row>
          <Txt v="caption" color={colors.textTertiary} center>Phone face down, one task only. Sessions of 15+ minutes earn XP (up to 3 a day).</Txt>
        </Card>
      )}

      {mode === 'breathing' && (
        <Card style={{ gap: 16 }}><Breathing onFinish={() => { success(); s.logMood({ mood: 'breathing', action: 'Breathing session', done: true, kind: 'low' }); }} /></Card>
      )}

      <Button label="Close" kind="ghost" onPress={() => router.back()} />
      <View style={{ height: 4, borderRadius: radius.sm }} />
    </Screen>
  );
}

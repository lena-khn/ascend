import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Choices, Field, Scale, SetbackResponse, TriggerForm } from '@/components/break';
import { Breathe } from '@/components/breathe';
import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/rpg';
import { Button, Card, Chip, Row, Screen, success, TopBar, Txt } from '@/components/ui';
import { rankedReplacements, type TriggerInfo } from '@/lib/break-core';
import { quitGuidance } from '@/lib/quit-core';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const STEPS = ['Pause', 'Breathe', 'Trigger', 'Instead', 'Timer', 'After'] as const;

/**
 * "I'm having an urge": pause → breathe → name the trigger → pick a replacement → short timer →
 * how do you feel now. Quick, and every step can be skipped.
 */
export default function Urge() {
  const { habit, quit } = useLocalSearchParams<{ habit?: string; quit?: string }>();
  const allHabits = useApp((s) => s.breaks.habits);
  const habits = allHabits.filter((h) => !h.archivedAt);
  const allTimers = useApp((s) => s.quit.timers);
  const timers = allTimers.filter((t) => !t.archivedAt);
  const logs = useApp((s) => s.breaks.logs);
  const logBreak = useApp((s) => s.logBreak);
  const logQuitCraving = useApp((s) => s.logQuitCraving);
  // Quit timers share this tool; their ids are prefixed with "q:" here so they can't clash with habits.
  const only = habits.length + timers.length === 1 ? (habits[0]?.id ?? `q:${timers[0].id}`) : undefined;
  const [openedAt] = useState(() => Date.now());
  const [habitId, setHabitId] = useState<string | undefined>(habit ?? (quit ? `q:${quit}` : only));
  const [step, setStep] = useState(0);
  const [intensity, setIntensity] = useState(3);
  const [trigger, setTrigger] = useState<TriggerInfo>({ emotions: [] });
  const [replacement, setReplacement] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const [minutes, setMinutes] = useState(5);
  const [elapsed, setElapsed] = useState(0); // seconds
  const [running, setRunning] = useState(false);
  const [feeling, setFeeling] = useState(3);
  const [note, setNote] = useState('');
  const [result, setResult] = useState<'resisted' | 'gave_in' | null>(null);
  const h = habits.find((x) => x.id === habitId);
  const qt = timers.find((t) => `q:${t.id}` === habitId);
  const reps = h ? rankedReplacements(h, logs) : qt ? quitGuidance(qt, openedAt).alternatives : [];
  const why = h?.why || qt?.plan.reasons;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setElapsed((e) => {
      if (e + 1 >= minutes * 60) { setRunning(false); success(); return minutes * 60; }
      return e + 1;
    }), 1000);
    return () => clearInterval(t);
  }, [running, minutes]);

  const next = () => setStep((x) => Math.min(STEPS.length - 1, x + 1));
  const finish = (outcome: 'resisted' | 'gave_in') => {
    if (qt) {
      const what = (custom.trim() || replacement[0]) || undefined;
      logQuitCraving(qt.id, { intensity, trigger, replacement: what, minutes: Math.ceil(elapsed / 60), outcome, feelingAfter: feeling, note });
      // Giving in is recorded honestly on the quit timer, where the user decides about a restart.
      if (outcome === 'gave_in') { router.replace(`/break/quit/setback?id=${qt.id}` as never); return; }
      success();
      setResult(outcome);
      return;
    }
    if (!h) return;
    const what = (custom.trim() || replacement[0]) || undefined;
    logBreak({ habitId: h.id, kind: outcome === 'gave_in' ? 'setback' : 'urge', intensity, trigger, replacement: what, minutes: Math.ceil(elapsed / 60), outcome, feelingAfter: feeling, note });
    if (outcome === 'resisted') success();
    setResult(outcome);
  };

  if (!habits.length && !timers.length) {
    return (
      <Screen>
        <TopBar title="I’m having an urge" />
        <Card><Txt v="bodyM">Start a quit timer or add a habit first.</Txt></Card>
        <Button label="Start a quit timer" onPress={() => router.replace('/break/quit/new' as never)} />
        <Button label="Add a habit" kind="secondary" onPress={() => router.replace('/break/new' as never)} />
      </Screen>
    );
  }

  if (result) {
    return (
      <Screen>
        <TopBar title="I’m having an urge" />
        {result === 'resisted' ? (
          <>
            <Card accent={colors.success} style={{ alignItems: 'center', paddingVertical: 24 }}>
              <Icon name="shield" size={40} color={colors.success} />
              <Txt v="headingL" center>You stayed in control</Txt>
              <Txt v="bodyM" color={colors.textSecondary} center>Each one you ride out gets easier.</Txt>
            </Card>
            <Button label="Done" onPress={() => router.back()} />
          </>
        ) : (
          <SetbackResponse habitId={h!.id} trigger={trigger} onDone={() => router.back()} />
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <TopBar title="I’m having an urge" />
      <Row gap={6}>{STEPS.map((x, i) => <View key={x} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.accent : colors.bgRaised }} />)}</Row>

      {step === 0 && (
        <>
          <Txt v="headingL">Pause.</Txt>
          <Txt v="bodyM" color={colors.textSecondary}>Urges pass within minutes.</Txt>
          {habits.length + timers.length > 1 && (
            <View style={{ gap: 8 }}>
              <Txt v="bodyS" color={colors.textSecondary}>About</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {timers.map((x) => <Chip key={x.id} label={x.title} selected={habitId === `q:${x.id}`} onPress={() => setHabitId(`q:${x.id}`)} />)}
                {habits.map((x) => <Chip key={x.id} label={x.title} selected={habitId === x.id} onPress={() => setHabitId(x.id)} />)}
              </View>
            </View>
          )}
          <Txt v="bodyS" color={colors.textSecondary}>How strong is it?</Txt>
          <Scale value={intensity} onChange={setIntensity} low="Mild" high="Very strong" />
          {!!why && <Card><Txt v="hudS" color={colors.accentLight}>YOUR REASON</Txt><Txt v="bodyM">{why}</Txt></Card>}
          {qt && (qt.category === 'alcohol' || qt.category === 'drugs') && <Txt v="caption" color={colors.textTertiary}>Feeling physically unwell? Get medical help.</Txt>}
          <Button label="Next" disabled={!h && !qt} onPress={next} />
        </>
      )}

      {step === 1 && <Breathe onDone={next} />}

      {step === 2 && (
        <>
          <Txt v="headingL">What triggered it?</Txt>
          <TriggerForm value={trigger} onChange={setTrigger} />
          <Button label="Next" onPress={next} />
        </>
      )}

      {step === 3 && (
        <>
          <Txt v="headingL">Do this instead</Txt>
          <Choices options={reps} value={replacement} onChange={(v) => { setReplacement(v); setCustom(''); }} />
          <Field value={custom} onChangeText={(t) => { setCustom(t); setReplacement([]); }} placeholder="Or something else" />
          <Button label="Next" disabled={!replacement.length && !custom.trim()} onPress={next} />
        </>
      )}

      {step === 4 && (
        <>
          <Txt v="headingL">{custom.trim() || replacement[0]}</Txt>
          {!running && elapsed === 0 && (
            <Row gap={8}>{[5, 10, 15].map((m) => <Chip key={m} label={`${m} min`} selected={minutes === m} onPress={() => setMinutes(m)} />)}</Row>
          )}
          <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
            <Txt v="timer">{fmt(minutes * 60 - elapsed)}</Txt>
            <ProgressBar progress={elapsed / (minutes * 60)} height={6} style={{ alignSelf: 'stretch' }} />
          </Card>
          {elapsed < minutes * 60 ? (
            <>
              <Button label={running ? 'Pause timer' : elapsed ? 'Resume' : 'Start timer'} icon={running ? 'pause' : 'play'} onPress={() => setRunning(!running)} />
              {elapsed > 0 && <Button label="I’m done early" kind="secondary" onPress={() => { setRunning(false); next(); }} />}
            </>
          ) : <Button label="Next" onPress={next} />}
        </>
      )}

      {step === 5 && (
        <>
          <Txt v="headingL">How do you feel now?</Txt>
          <Scale value={feeling} onChange={setFeeling} low="Still struggling" high="Calm and in control" />
          <Field value={note} onChangeText={setNote} placeholder="A private note (optional)" multiline />
          <Button label="The urge passed" icon="check" onPress={() => finish('resisted')} />
          <Button label="I gave in this time" kind="secondary" onPress={() => finish('gave_in')} />
        </>
      )}
    </Screen>
  );
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

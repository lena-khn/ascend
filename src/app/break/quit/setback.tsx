import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Field, TriggerForm } from '@/components/break';
import { Icon } from '@/components/icon';
import { SafetyCard, Tray, TrayOption, useNow, WhenPicker } from '@/components/quit';
import { Button, Card, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import type { TriggerInfo } from '@/lib/break-core';
import { humanDuration, longestMs, setbackSupport } from '@/lib/quit-core';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

/** Record a setback honestly, decide whether the timer restarts, and get one practical next step. */
export default function QuitSetback() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useApp((s) => s.quit.timers.find((x) => x.id === id));
  const record = useApp((s) => s.quitSetback);
  const [when, setWhen] = useState<'now' | 'earlier'>('now');
  const [at, setAt] = useState(() => Date.now() - 60 * 60_000);
  const [trigger, setTrigger] = useState<TriggerInfo>({ emotions: [] });
  const [note, setNote] = useState('');
  const [restart, setRestart] = useState(true);
  const [saved, setSaved] = useState<{ lines: string[]; nextStep: string } | null>(null);
  const now = useNow(30_000);

  if (!t) return <Screen><TopBar title="Setback" /><Txt v="bodyM">This timer no longer exists.</Txt></Screen>;

  if (saved) {
    return (
      <Screen footer={<Button label="Back to my timer" onPress={() => router.back()} />}>
        <TopBar title="Setback" />
        <Card>
          <Row gap={8}><Icon name="heart" size={16} color={colors.accentLight} /><Txt v="hudS" color={colors.accentLight}>RECORDED HONESTLY</Txt></Row>
          {saved.lines.map((l, i) => <Txt key={i} v="bodyM">{l}</Txt>)}
          <Txt v="bodyMStrong">{saved.nextStep}</Txt>
        </Card>
        <Txt v="bodyS" color={colors.textSecondary}>{restart ? 'Timer restarted. Earlier period saved in History.' : 'Timer still running.'}</Txt>
        <Button label="Update my quit plan" kind="secondary" icon="edit" onPress={() => router.replace(`/break/quit/plan?id=${t.id}` as never)} />
        <SafetyCard category={t.category} />
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label="Record honestly" onPress={() => {
      const support = setbackSupport(t, trigger, now);
      record(t.id, { at: when === 'now' ? Date.now() : at, trigger, note, restart });
      setSaved(support);
    }} />}>
      <TopBar title="Setback" />
      <Card>
        <Txt v="headingM">It happens. Let’s look at it together.</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>Your longest period ({humanDuration(longestMs(t, now))}) and milestones stay.</Txt>
      </Card>

      <SectionHeader title="When was it?" />
      <Tray label="When">
        <TrayOption on={when === 'now'} onPress={() => setWhen('now')} label="Just now" />
        <TrayOption on={when === 'earlier'} onPress={() => setWhen('earlier')} label="Earlier" />
      </Tray>
      {when === 'earlier' && <WhenPicker value={at} onChange={setAt} min={t.startedAt} />}

      <SectionHeader title="What triggered it?" />
      <TriggerForm value={trigger} onChange={setTrigger} />
      <Field value={note} onChangeText={setNote} placeholder="What happened? (private, optional)" multiline />

      <SectionHeader title="Restart the timer?" />
      <Tray label="Restart">
        <TrayOption on={restart} onPress={() => setRestart(true)} label="Restart" sub="from that moment" />
        <TrayOption on={!restart} onPress={() => setRestart(false)} label="Keep running" sub="just record it" />
      </Tray>
    </Screen>
  );
}

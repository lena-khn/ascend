import { router } from 'expo-router';

import { OnboardingStep, PillSelect } from '@/components/onboarding';
import { Chip, Input, Row, Txt } from '@/components/ui';
import { nextStep, useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

const WAKE = ['05:00', '06:00', '06:30', '07:00', '07:30', '08:00', '09:00', '10:00'];
const SLEEP = ['21:30', '22:00', '22:30', '23:00', '23:30', '00:00', '01:00'];
const BUSY = [
  { label: '8–4', from: '08:00', to: '16:00' },
  { label: '9–5', from: '09:00', to: '17:00' },
  { label: '10–6', from: '10:00', to: '18:00' },
  { label: 'Afternoons', from: '13:00', to: '18:00' },
];
const CURRENT_HABITS = ['Exercise', 'Read', 'Study', 'Wake up early', 'Journal', 'Eat well', 'Sleep 7+ hours', 'Pray or meditate'];

/** Your real day, so missions land at times you can actually do them. */
export default function Schedule() {
  const d = useDraft();
  const sch = d.schedule ?? { wake: '07:00', sleep: '23:00', busyFrom: '09:00', busyTo: '17:00', busyDays: 'weekdays' as const };
  const put = (p: Partial<typeof sch>) => d.set({ schedule: { ...sch, ...p } });
  const next = () => router.push(nextStep('schedule', d.goals) as never);
  return (
    <OnboardingStep step={8} title="Your day" subtitle="Missions are timed around your sleep and your work or school hours." cta="Continue" onNext={next} secondary="Skip for now" onSecondary={next}>
      <Txt v="headingS">I usually wake up at</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{WAKE.map((t) => <Chip key={t} label={t} selected={sch.wake === t} onPress={() => put({ wake: t })} />)}</Row>
      <Txt v="headingS">I usually go to bed at</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{SLEEP.map((t) => <Chip key={t} label={t} selected={sch.sleep === t} onPress={() => put({ sleep: t })} />)}</Row>
      <Txt v="headingS">Work or school, Monday to Friday</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {BUSY.map((b) => <Chip key={b.label} label={b.label} selected={sch.busyDays === 'weekdays' && sch.busyFrom === b.from && sch.busyTo === b.to} onPress={() => put({ busyFrom: b.from, busyTo: b.to, busyDays: 'weekdays' })} />)}
        <Chip label="No fixed hours" selected={sch.busyDays === 'none'} onPress={() => put({ busyDays: 'none' })} />
      </Row>
      <Txt v="headingS" style={{ marginTop: 8 }}>What do you already do?</Txt>
      <Txt v="bodyS" color={colors.textSecondary}>Your plan builds on these instead of starting from zero.</Txt>
      <PillSelect options={CURRENT_HABITS} selected={d.current ?? []} onToggle={(v) => d.toggle('current', v)} />
      <Input label="Injuries or limitations (optional)" value={d.limits ?? ''} onChangeText={(t) => d.set({ limits: t })} placeholder="e.g. bad knee, no jumping" />
    </OnboardingStep>
  );
}

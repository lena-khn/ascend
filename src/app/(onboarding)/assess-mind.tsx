import { router } from 'expo-router';

import { OnboardingStep, PillSelect } from '@/components/onboarding';
import { Chip, Input, Row, Txt } from '@/components/ui';
import { DISTRACTIONS } from '@/data/goals';
import { nextStep, useDraft } from '@/store/onboarding';

const TOPICS = ['Habits', 'Psychology', 'Business', 'Money', 'Learning', 'Philosophy', 'Leadership', 'Communication', 'Fitness'];

export default function AssessMind() {
  const d = useDraft();
  const studies = d.goals.some((g) => ['academics', 'skills'].includes(g));
  const reads = d.goals.some((g) => ['reading', 'thinking', 'money'].includes(g));
  const prod = d.goals.some((g) => ['productivity', 'procrastination', 'discipline'].includes(g));
  return (
    <OnboardingStep step={3} title="Your mind and focus" subtitle="A few quick questions so your study, reading and focus plan fit." cta="Continue" onNext={() => router.push(nextStep('assess-mind', d.goals) as never)}>
      {studies && (
        <>
          <Input label="What do you want to study or learn?" value={d.study.subject} onChangeText={(t) => d.setIn('study', { subject: t })} placeholder="e.g. Calculus, Spanish, coding" />
          <Txt v="headingS">Your current level</Txt>
          <Row gap={8}>{([['new', 'Brand new'], ['some', 'Some basics'], ['advanced', 'Advanced']] as const).map(([id, l]) => <Chip key={id} label={l} selected={d.study.level === id} onPress={() => d.setIn('study', { level: id })} />)}</Row>
          <Txt v="headingS">Study time per day</Txt>
          <Row gap={8}>{[20, 30, 45, 60, 90].map((m) => <Chip key={m} label={`${m} min`} selected={d.study.minutes === m} onPress={() => d.setIn('study', { minutes: m })} />)}</Row>
        </>
      )}
      {(reads || !studies) && (
        <>
          <Txt v="headingS">Books read in the last 6 months</Txt>
          <Row gap={8}>{(['0', '1–2', '3–5', '6+'] as const).map((r) => <Chip key={r} label={r} selected={d.reading.recent === r} onPress={() => d.setIn('reading', { recent: r })} />)}</Row>
          <Txt v="headingS">Topics you’re curious about</Txt>
          <PillSelect options={TOPICS} selected={d.reading.topics} onToggle={(t) => d.setIn('reading', { topics: d.reading.topics.includes(t) ? d.reading.topics.filter((x) => x !== t) : [...d.reading.topics, t] })} />
        </>
      )}
      {prod && (
        <>
          <Txt v="headingS">Your biggest distractions</Txt>
          <PillSelect options={DISTRACTIONS} selected={d.productivity.distractions} onToggle={(t) => d.setIn('productivity', { distractions: d.productivity.distractions.includes(t) ? d.productivity.distractions.filter((x) => x !== t) : [...d.productivity.distractions, t] })} />
          <Txt v="headingS">When do you focus best?</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>{(['morning', 'afternoon', 'evening', 'night'] as const).map((h) => <Chip key={h} label={h[0].toUpperCase() + h.slice(1)} selected={d.productivity.hours === h} onPress={() => d.setIn('productivity', { hours: h })} />)}</Row>
        </>
      )}
    </OnboardingStep>
  );
}

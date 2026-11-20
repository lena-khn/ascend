import { router } from 'expo-router';
import { View } from 'react-native';

import { OnboardingStep, OptionRow } from '@/components/onboarding';
import { Card, Chip, Row, Txt } from '@/components/ui';
import { useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

const OPTIONS = [
  { m: 15, label: '15 min', sub: 'A small start' },
  { m: 30, label: '30 min', sub: 'Recommended for new routines' },
  { m: 60, label: '60 min', sub: 'Steady progress' },
  { m: 90, label: '90+ min', sub: 'Big season, with rest days built in' },
];

const shift = (hhmm: string, mins: number) => {
  const [h, m] = hhmm.split(':').map(Number);
  const t = (h * 60 + m + mins + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

export default function Time() {
  const { minutes, bestTimes, wake, sleep, set, toggle } = useDraft();
  return (
    <OnboardingStep step={4} title="How much time can you give each day?" subtitle="Be honest. We plan for your real life, not your best day." cta="Continue" onNext={() => router.push('/start-small')}>
      <View style={{ gap: 8 }}>
        {OPTIONS.map((o) => <OptionRow key={o.m} label={o.label} sub={o.sub} icon="clock" selected={minutes === o.m} onPress={() => set({ minutes: o.m })} />)}
      </View>
      <Txt v="headingS">Best time for you</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {['Morning', 'Midday', 'Evening', 'Night'].map((t) => <Chip key={t} label={t} selected={bestTimes.includes(t)} onPress={() => toggle('bestTimes', t)} />)}
      </Row>
      <Row gap={10}>
        {([['Wake up', 'wake', wake], ['Sleep', 'sleep', sleep]] as const).map(([label, key, value]) => (
          <Card key={key} style={{ flex: 1, gap: 6, padding: 14 }}>
            <Txt v="bodyS" color={colors.textTertiary}>{label}</Txt>
            <Row between>
              <Txt v="hudM" onPress={() => set({ [key]: shift(value, -30) })}>–</Txt>
              <Txt v="hudM">{value}</Txt>
              <Txt v="hudM" onPress={() => set({ [key]: shift(value, 30) })}>+</Txt>
            </Row>
          </Card>
        ))}
      </Row>
    </OnboardingStep>
  );
}

import { router } from 'expo-router';
import { View } from 'react-native';

import { ChoiceBox, OnboardingStep } from '@/components/onboarding';
import { Input, Txt } from '@/components/ui';
import { nextStep, useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

const COACH = [
  { id: 'direct', label: 'Direct', sub: 'Short, honest, no sugar-coating.' },
  { id: 'supportive', label: 'Supportive', sub: 'Encouraging, celebrates small wins.' },
  { id: 'calm', label: 'Calm', sub: 'Gentle and steady, no pressure.' },
] as const;

/** Where you want to be in 30, 90 and 365 days, and how you want to be coached. Optional. */
export default function Horizons() {
  const d = useDraft();
  const h = d.horizons ?? { d30: '', d90: '', d365: '' };
  const next = () => router.push(nextStep('horizons', d.goals) as never);
  return (
    <OnboardingStep step={6} title="Where do you want to be?" subtitle="Optional. Each answer becomes a goal with a deadline, so your missions always point somewhere." cta="Continue" onNext={next} secondary="Skip for now" onSecondary={next}>
      <Input label="In 30 days" value={h.d30} onChangeText={(t) => d.set({ horizons: { ...h, d30: t } })} placeholder="Train 3 times a week without missing" />
      <Input label="In 90 days" value={h.d90} onChangeText={(t) => d.set({ horizons: { ...h, d90: t } })} placeholder="Do 10 strict push-ups" />
      <Input label="In a year" value={h.d365} onChangeText={(t) => d.set({ horizons: { ...h, d365: t } })} placeholder="Read 12 books" />
      <Txt v="headingS" style={{ marginTop: 8 }}>How should your coach talk to you?</Txt>
      <View style={{ gap: 10 }}>
        {COACH.map((c) => <ChoiceBox key={c.id} label={c.label} sub={c.sub} selected={d.coach === c.id} onPress={() => d.set({ coach: c.id })} />)}
      </View>
      <Txt v="caption" color={colors.textTertiary}>You can change all of this later in Settings.</Txt>
    </OnboardingStep>
  );
}

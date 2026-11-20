import { router } from 'expo-router';
import { View } from 'react-native';

import { ChoiceBox, OnboardingStep, PillSelect } from '@/components/onboarding';
import { Input, Txt } from '@/components/ui';
import { AGE_RANGES, LIFESTYLES } from '@/data/goals';
import { nextStep, useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

export default function About() {
  const d = useDraft();
  const ok = d.age && d.name.trim() && d.lifestyle;
  return (
    <OnboardingStep step={1} title="Let’s start with you" subtitle="Only what we need to make your plan fit your life." cta="Continue" disabled={!ok} onNext={() => router.push(nextStep('about', d.goals) as never)}>
      <Input label="What should we call you?" value={d.name} onChangeText={(t) => d.set({ name: t })} placeholder="Name or username" />
      <Txt v="headingS">How old are you?</Txt>
      <View style={{ gap: 10 }}>
        {AGE_RANGES.map((a) => <ChoiceBox key={a} label={a} selected={d.age === a} onPress={() => d.set({ age: a })} />)}
      </View>
      {d.age === '13–17' && <Txt v="bodyS" color={colors.textSecondary}>Your plan will use age-appropriate training, no diet targets, and stronger privacy defaults.</Txt>}
      <Txt v="headingS">What does your life look like right now?</Txt>
      <PillSelect options={LIFESTYLES} selected={d.lifestyle ? [d.lifestyle] : []} onToggle={(v) => d.set({ lifestyle: v })} />
      <Input label="What do you study or do for work? (optional)" value={d.occupation} onChangeText={(t) => d.set({ occupation: t })} placeholder="e.g. Engineering student, designer" />
    </OnboardingStep>
  );
}

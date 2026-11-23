import { useEffect } from 'react';
import { View } from 'react-native';

import { ChoiceBox, OnboardingStep, PillSelect } from '@/components/onboarding';
import { Txt } from '@/components/ui';
import { FAITHS, PRACTICES } from '@/data/content';
import { loadDetails, saveDetails } from '@/lib/plan-details';
import { useDraft } from '@/store/onboarding';
import { colors } from '@/theme';

/** Spiritual practice, asked only when someone opens Spiritual growth (never during onboarding). */
export default function Faith() {
  useEffect(loadDetails, []);
  const d = useDraft();
  return (
    <OnboardingStep step={0} title="Spiritual growth, your way" cta="Save" onNext={() => saveDetails('faithSetAt')}
      secondary="Skip" onSecondary={() => { d.set({ faith: null, practices: [] }); saveDetails('faithSetAt'); }}>
      <Txt v="bodyS" color={colors.textSecondary}>Private. Never ranked.</Txt>
      <View style={{ gap: 10 }}>
        {FAITHS.map((f) => <ChoiceBox key={f} label={f === 'Not religious' ? 'Not religious — gratitude & purpose' : f} selected={d.faith === f} onPress={() => d.set({ faith: f, practices: [] })} />)}
      </View>
      {d.faith && (
        <>
          <Txt v="headingS">Practices to strengthen</Txt>
          <PillSelect options={PRACTICES[d.faith]} selected={d.practices} onToggle={(p) => d.toggle('practices', p, 3)} />
        </>
      )}
    </OnboardingStep>
  );
}

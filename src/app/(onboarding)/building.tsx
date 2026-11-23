import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { StepBar } from '@/components/onboarding';
import { Ring } from '@/components/rpg';
import { Emblem, Orb, Screen, Txt } from '@/components/ui';
import { addDays, dateKey } from '@/lib/dates';
import { generatePlan, horizonGoals } from '@/lib/plan';
import { useApp } from '@/store/app';
import { useDraft } from '@/store/onboarding';
import { colors } from '@/theme';
import { duration } from '@/theme/motion';

const STEPS = ['Your goals', 'Your level and time', 'Your first missions'];

export default function Building() {
  const d = useDraft();
  const setPlan = useApp((s) => s.setPlan);
  const setAssessment = useApp((s) => s.setAssessment);
  const [i, setI] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setI((x) => x + 1), 450);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (i < STEPS.length) return;
    const { set: _s, setIn: _si, toggle: _t, load: _l, email: _e, ...assessment } = d;
    setAssessment(assessment);
    setPlan(generatePlan(assessment));
    const app = useApp.getState();
    if (assessment.coach) app.setPrefs({ tone: assessment.coach });
    if (assessment.schedule) app.setProfile({ wake: assessment.schedule.wake, sleep: assessment.schedule.sleep });
    // 30/90/365-day answers become real goals (once — editing answers doesn't duplicate them).
    for (const g of horizonGoals(assessment)) {
      if (app.goals.some((x) => x.title.toLowerCase() === g.title.toLowerCase())) continue;
      app.addGoal({ title: g.title, pillar: 'growth', term: g.term, deadline: addDays(dateKey(), g.days), why: assessment.futureSelf || undefined, milestones: [] });
    }
    router.replace('/start' as never);
  }, [i, d, setAssessment, setPlan]);

  return (
    <Screen scroll={false} orbs={<Orb size={460} color="#FFFFFF" opacity={0.07} style={{ left: -40, top: 80 }} />}>
      <StepBar step={5} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 }}>
        <Ring progress={Math.min(1, i / STEPS.length)} size={160}>
          <Emblem size={64} />
        </Ring>
        <Txt v="displayM" center>Building your journey</Txt>
        <View style={{ gap: 8, alignSelf: 'stretch' }}>
          {STEPS.slice(0, Math.min(i + 1, STEPS.length)).map((s, k) => (
            <Animated.View key={s} entering={FadeInDown.duration(duration.base)}>
              <Txt v="hudS" color={k < i ? colors.accentLight : colors.textSecondary} center>{k < i ? '✓ ' : ''}{s.toUpperCase()}</Txt>
            </Animated.View>
          ))}
        </View>
      </View>
    </Screen>
  );
}

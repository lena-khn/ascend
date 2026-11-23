import { router } from 'expo-router';

import { markOnce } from '@/lib/journey-metrics';
import { generatePlan } from '@/lib/plan';
import { useApp } from '@/store/app';
import { useDraft } from '@/store/onboarding';

/**
 * Optional details (training setup, spiritual practice) are asked when they become relevant, not
 * during onboarding. Saving them refreshes the plan's program; existing habits are left as they are.
 */
export function loadDetails() {
  const a = useApp.getState().assessment;
  if (a) useDraft.getState().load(a);
}

export function saveDetails(which: 'trainingSetAt' | 'faithSetAt') {
  const { set: _s, setIn: _si, toggle: _t, load: _l, email: _e, ...assessment } = useDraft.getState();
  const app = useApp.getState();
  app.setAssessment(assessment);
  if (app.plan) app.setPlan(generatePlan(assessment));
  if (which === 'faithSetAt') app.setProfile({ faith: assessment.faith });
  markOnce(which);
  if (router.canGoBack()) router.back(); else router.replace('/');
}

import { router } from 'expo-router';

import { markOnce } from '@/lib/journey-metrics';
import { generatePlan, type Assessment } from '@/lib/plan';
import { assessmentFor, buildDevelopmentPlan, DEFAULT_PREFS } from '@/lib/plan-setup';
import { useApp } from '@/store/app';

/**
 * Optional details (training setup, spiritual practice), asked when they become relevant — in
 * their own screens under /plan-details, never in onboarding. Saving them refreshes the plan's
 * content; existing habits are left as they are.
 */

/** The saved answers to edit (a fresh set if there are none yet). */
export function currentAssessment(): Assessment {
  const s = useApp.getState();
  return s.assessment ?? assessmentFor(s.plan?.prefs ?? DEFAULT_PREFS, null);
}

export function saveDetails(which: 'trainingSetAt' | 'faithSetAt', assessment: Assessment) {
  const app = useApp.getState();
  app.setAssessment(assessment);
  const cur = app.plan;
  if (cur) {
    // A plan made in "My plan" keeps its own answers, id, status and dates; only its content refreshes.
    const next = cur.prefs ? buildDevelopmentPlan(cur.prefs, assessment, cur.variant ?? 0) : generatePlan(assessment);
    app.setPlan({ ...next, id: cur.id, status: cur.status, startDate: cur.startDate, activatedAt: cur.activatedAt, pausedAt: cur.pausedAt, pausedHabitIds: cur.pausedHabitIds, joinChallenge: cur.joinChallenge });
  }
  if (which === 'faithSetAt') app.setProfile({ faith: assessment.faith });
  markOnce(which);
  if (router.canGoBack()) router.back(); else router.replace('/');
}

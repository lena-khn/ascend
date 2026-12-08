import type { IconName } from '@/components/icon';
import { COSMETICS } from '@/data/cosmetics';

// What ASCEND Premium really includes. Shared by the Premium screen, the Premium popup and the
// contextual prompts: keep it honest. Add a line here only when the matching feature is actually
// gated in the app, and say where:
//   * insights   src/components/premium-insights.tsx (Streaks → Overview), src/lib/insights.ts
//   * limits     src/lib/xp.ts FREE_LIMITS, checked in habit/new and goal/new
//   * cosmetics  unlock { by: 'premium' } in src/data/cosmetics.ts; the server checks Premium before
//                showing them to others (sync.ts publicLook)
// `line` is the one-line version the paywalls show; `title` and `body` are the longer explanation.
export const PREMIUM_BENEFITS: { id: 'insights' | 'limits' | 'cosmetics' | 'support'; icon: IconName; title: string; line: string; body: string }[] = [
  { id: 'insights', icon: 'brain', title: 'Premium Insights', line: 'Insights from your own record', body: 'Your strongest and weakest weekday, a 12-week trend and the habit that’s slipping, from your own record.' },
  { id: 'limits', icon: 'plus', title: 'Unlimited habits and goals', line: 'No limit on habits or goals', body: 'Free has 5 active habits and 3 active goals. Premium removes both limits.' },
  { id: 'cosmetics', icon: 'crown', title: 'The Sovereign collection', line: 'The Sovereign collection for your character', body: 'Six Premium items for your character: two auras, a backdrop, a frame, a title and a motion.' },
  { id: 'support', icon: 'heart', title: 'Keeps ASCEND ad-free', line: 'No ads, and your data is never sold', body: 'Premium pays for the servers and new features. No ads, no data sold.' },
];

/** The Premium cosmetics, straight from the catalogue (never a separate list that could drift). */
export const PREMIUM_COSMETICS = COSMETICS.filter((c) => c.unlock.by === 'premium');

/** Configured list prices (USD). Store builds always show Google Play's localised price instead. */
export const PREMIUM_PRICES = { monthly: 9.99, annual: 79.99 } as const;

/** Why someone opened Premium, so the screen can lead with what they were looking at. */
export const PREMIUM_CONTEXT: Record<string, { eyebrow: string; title: string; body: string }> = {
  limits: { eyebrow: 'YOU’VE REACHED THE FREE LIMIT', title: 'Room for every habit you’re building', body: 'Free includes 5 active habits and 3 active goals. Premium removes the limits. Everything you’ve already made stays, on either plan.' },
  insights: { eyebrow: 'PREMIUM INSIGHTS', title: 'See the pattern behind your missed days', body: 'Find your strongest and weakest weekday, your 12-week trend and the habit that needs attention, all calculated on your phone from your own record.' },
  cosmetics: { eyebrow: 'SOVEREIGN COLLECTION', title: 'Dress your character for the climb', body: 'Six Premium items for your character. They’re cosmetic only: they never change XP, ranks or results.' },
};

import type { IconName } from '@/components/icon';

/** What ASCEND Premium really includes. Shared by the Premium sheet and the Premium popup: keep it honest. */
// Only what Premium really unlocks today (src/lib/xp.ts FREE_LIMITS, checked in habit/new and goal/new).
// Add a line here only when the matching feature is actually gated.
export const PREMIUM_BENEFITS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'plus', title: 'Unlimited habits', body: 'Free: up to 5 active habits.' },
  { icon: 'target', title: 'Unlimited goals', body: 'Free: up to 3 active goals.' },
  { icon: 'heart', title: 'Support ASCEND', body: 'Keeps the app independent and ad-free.' },
  { icon: 'shield', title: 'Fair for everyone', body: 'XP, ranks, community and stats are never behind Premium.' },
];

/** Configured list prices (USD). Store builds always show Google Play's localised price instead. */
export const PREMIUM_PRICES = { monthly: 9.99, annual: 79.99 } as const;

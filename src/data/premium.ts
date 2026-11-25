import type { IconName } from '@/components/icon';

/** What ASCEND Premium really includes. Shared by the Premium sheet and the Premium popup: keep it honest. */
export const PREMIUM_BENEFITS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'plus', title: 'Unlimited habits and goals', body: 'Free: 5 habits and 3 goals.' },
  { icon: 'dumbbell', title: 'Training programs', body: '4–12 week plans for every path.' },
  { icon: 'chart', title: 'Deep insights', body: 'Monthly reports and patterns.' },
  { icon: 'flag', title: 'Custom challenges', body: 'Create private and exclusive ones.' },
  { icon: 'sparkles', title: 'Themes and profile extras', body: 'Every frame, title and theme.' },
];

/** Configured list prices (USD). Store builds always show Google Play's localised price instead. */
export const PREMIUM_PRICES = { monthly: 9.99, annual: 79.99 } as const;

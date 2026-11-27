import { Redirect, Stack, usePathname } from 'expo-router';

import { hasOnboarded, useApp } from '@/store/app';
import { colors } from '@/theme';

/**
 * The introduction questions run once, when someone first joins. After onboarding is complete,
 * nothing can send you through them again: an old link or a sign-up on a phone that's already set
 * up goes Home instead. Plans are made in their own flow (/plan-setup).
 * (Sign-in screens, the closing "start" screen and the optional detail screens stay reachable.)
 */
const INTRO = ['/about', '/level', '/daily', '/aim', '/style', '/building'];

export default function OnboardingLayout() {
  const onboarded = useApp(hasOnboarded);
  const path = usePathname();
  if (onboarded && INTRO.includes(path)) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgBase }, animation: 'slide_from_right' }} />;
}

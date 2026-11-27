import { Redirect, Tabs, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { TabBar } from '@/components/tab-bar';
import { useAuth } from '@/lib/session';
import { restoreOnce } from '@/lib/sync';
import { hasOnboarded, useApp } from '@/store/app';
import { colors } from '@/theme';

// Stable identities, so a re-render of this layout doesn't hand the navigator new options/tab bar.
const SCREEN_OPTIONS = { headerShown: false, animation: 'fade' } as const;
const renderTabBar = (props: { state: { index: number; routes: { key: string; name: string }[] }; navigateToTab: (routeKey: string) => void }) => (
  <TabBar state={props.state} navigateToTab={props.navigateToTab} />
);

/** Sends people who haven't finished setup on. Reads the path only here, not in the tab layout. */
function SetupRedirect({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
  return <Redirect href={signedIn ? '/about' : ({ pathname: '/welcome', params: path && path !== '/' ? { next: path } : {} } as never)} />;
}

export default function TabsLayout() {
  const onboarded = useApp(hasOnboarded);
  const flagged = useApp((s) => s.profile.onboarded);
  // Older accounts with progress but no saved flag: record it, so onboarding never shows again.
  useEffect(() => { if (onboarded && !flagged) useApp.getState().setProfile({ onboarded: true }); }, [onboarded, flagged]);
  const auth = useAuth();
  // A signed-in person on a new browser/phone has no local progress yet. Bring their account's
  // progress back first instead of showing the welcome screen ("Get started / I already have an
  // account"), which looked like being asked to log in again.
  const [restoredFor, setRestoredFor] = useState<string | null>(null);
  const restoring = !onboarded && auth.status === 'signedIn' && !!auth.userId && restoredFor !== auth.userId;
  useEffect(() => {
    if (onboarded || auth.status !== 'signedIn' || !auth.userId) return;
    let alive = true;
    const uid = auth.userId;
    restoreOnce(uid).finally(() => { if (alive) setRestoredFor(uid); });
    return () => { alive = false; };
  }, [onboarded, auth.status, auth.userId]);

  if (!onboarded) {
    if (restoring) return <View style={{ flex: 1, backgroundColor: colors.bgBase, justifyContent: 'center' }}><ActivityIndicator color={colors.textTertiary} accessibilityLabel="Loading your account" /></View>;
    // Signed in but never set up a plan: personalise (no login). Signed out: the normal welcome.
    return <SetupRedirect signedIn={auth.status === 'signedIn'} />;
  }
  return (
    <Tabs screenOptions={SCREEN_OPTIONS} tabBar={renderTabBar}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="journey" />
      <Tabs.Screen name="progress" />
      <Tabs.Screen name="community" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

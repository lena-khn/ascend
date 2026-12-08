import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import { PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans';
import { Unbounded_600SemiBold, Unbounded_700Bold } from '@expo-google-fonts/unbounded';
import { useFonts } from 'expo-font';
import { DarkTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { CelebrationHost } from '@/components/celebrations';
import { PremiumPromoHost } from '@/components/premium-promo';
import { DialogHost } from '@/components/sheet';
import { useEntitlementSync } from '@/lib/billing';
import { scheduleAll, syncCommunity, syncInbox, useNotificationRouting } from '@/lib/notify';
import { ensureDevice } from '@/lib/e2ee';
import { registerForPush, unregisterPush } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { heartbeat } from '@/lib/social';
import { onBeforeSignOut, AuthProvider, useAuth } from '@/lib/session';
import { releaseLocal } from '@/lib/local-owner';
import { useReviewPrompt } from '@/lib/review';
import { useStreakShare } from '@/lib/streak-share';
import { clearTelemetry, reportError, useTelemetry } from '@/lib/telemetry';
import { flushSync, forgetSession, restoreOnce, startSync } from '@/lib/sync';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bgBase, card: colors.bgSurface, primary: colors.accent, text: colors.textPrimary, border: colors.borderSubtle } };

/**
 * Shown instead of a white screen when a screen crashes: the error is reported (scrubbed of personal
 * details) and the person can try again or go Home. Expo Router uses this for every screen below.
 */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => { reportError(error, { fatal: true }); }, [error]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
      <Text style={{ color: colors.textPrimary, fontSize: 22, fontWeight: '700', textAlign: 'center' }}>Something went wrong</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 15, textAlign: 'center' }}>Your progress is safe. We’ve been told about this problem.</Text>
      <Pressable accessibilityRole="button" onPress={() => { retry().catch(() => {}); }} style={{ marginTop: 8, height: 50, paddingHorizontal: 28, borderRadius: 25, backgroundColor: colors.accent, justifyContent: 'center' }}>
        <Text style={{ color: colors.textOnAccent, fontSize: 16, fontWeight: '700' }}>Try again</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.replace('/')} hitSlop={10}>
        <Text style={{ color: colors.textSecondary, fontSize: 15 }}>Go to Home</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  // One shared authentication state for every screen.
  return <AuthProvider><RootApp /></AuthProvider>;
}

function RootApp() {
  const [fontsLoaded, fontError] = useFonts({
    Unbounded_600SemiBold, Unbounded_700Bold,
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold,
    SpaceMono_400Regular, SpaceMono_700Bold,
  });
  const [hydrated, setHydrated] = useState(useApp.persist.hasHydrated());
  useEffect(() => useApp.persist.onFinishHydration(() => setHydrated(true)), []);

  // Notifications: rebuild scheduled reminders whenever anything they depend on changes, and on
  // every return to the app; record passed reminders and updates in the notification centre.
  const habits = useApp((s) => s.habits);
  const completions = useApp((s) => s.completions);
  const paused = useApp((s) => s.paused);
  const prefs = useApp((s) => s.prefs);
  const notif = useApp((s) => s.notif);
  const daily = useApp((s) => s.daily);
  const promises = useApp((s) => s.promises);
  const reviews = useApp((s) => s.reviews);
  useEffect(() => {
    if (!hydrated) return;
    scheduleAll(useApp.getState());
  }, [hydrated, habits, completions, paused, prefs, notif, daily, promises, reviews]);

  // One shared session for every screen (src/lib/session.tsx).
  const auth = useAuth();
  const userId = auth.userId;
  useEffect(() => {
    if (!hydrated) return;
    const refresh = () => { syncInbox(useApp.getState()); if (userId) syncCommunity(userId).catch(() => {}); };
    refresh();
    const timer = setInterval(refresh, 5 * 60 * 1000); // keeps the inbox live while the app is open
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { scheduleAll(useApp.getState()); refresh(); } });
    return () => { sub.remove(); clearInterval(timer); };
  }, [hydrated, userId]);
  useNotificationRouting();
  // Streak milestones go to the Community feed; 30/60/90 days unlock creating groups.
  useStreakShare(hydrated ? userId : null);
  // Usage analytics and error reports (own Supabase, no personal content), and the rating prompt.
  useTelemetry(hydrated ? userId : null);
  useReviewPrompt();
  // Premium mirrors the server entitlement (Google Play, verified on the server). No-op while billing is off.
  useEntitlementSync(hydrated ? userId : null, hydrated && auth.status === 'signedOut');

  // Cloud sync while signed in (no-op until a Supabase project is connected).
  useEffect(() => {
    if (!hydrated || !userId) return;
    let stop = () => {};
    let alive = true;
    restoreOnce(userId)
      .then((r) => { if (r === 'locked') router.push('/backup' as never); }) // encrypted backup: ask for the passphrase
      .finally(() => { if (alive) stop = startSync(userId); });
    return () => { alive = false; stop(); };
  }, [hydrated, userId]);
  // Before an intentional sign-out: stop push to this phone for this account, save the latest
  // progress to the account, then put this account's progress away (src/lib/local-owner.ts) so the
  // next person on this phone never sees it and it is never uploaded into another account.
  useEffect(() => onBeforeSignOut(async (uid) => {
    await unregisterPush().catch(() => {});
    await flushSync();
    await releaseLocal(uid);
    forgetSession();
    clearTelemetry();
  }), []);

  // Presence: a heartbeat every minute while the app is in front (the server hides it if you
  // turned online status off). Also make sure this device has its encryption keys registered.
  useEffect(() => {
    if (!userId) return;
    ensureDevice(userId).catch(() => {});
    heartbeat();
    // Re-register the push token if the person already allowed notifications (never prompts here),
    // and let the server check for ranking changes since last time.
    supabase?.rpc('my_profile').then(({ data }) => { if ((data as { push_enabled: boolean }[] | null)?.[0]?.push_enabled) registerForPush(false).catch(() => {}); });
    supabase?.rpc('rank_check').then(() => {}, () => {});
    let timer: ReturnType<typeof setInterval> | null = setInterval(heartbeat, 60_000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') { heartbeat(); if (!timer) timer = setInterval(heartbeat, 60_000); }
      else if (timer) { clearInterval(timer); timer = null; }
    });
    return () => { sub.remove(); if (timer) clearInterval(timer); };
  }, [userId]);

  // Keep the splash screen up until the saved session is restored, so nobody sees a login prompt flash.
  const ready = (fontsLoaded || !!fontError) && hydrated && auth.status !== 'loading';
  useEffect(() => { if (ready) SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bgBase }}>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <View style={{ flex: 1 }}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bgBase }, animation: 'fade_from_bottom' }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="(onboarding)" options={{ animation: 'fade' }} />
            <Stack.Screen name="habit/log" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.62, 0.95], sheetGrabberVisible: true, sheetCornerRadius: 28, contentStyle: { backgroundColor: colors.bgSurface } }} />
            {/* Premium slides up as a full-height sheet with its own close button; it never opens by itself. */}
            <Stack.Screen name="premium" options={{ presentation: 'modal', animation: 'slide_from_bottom', gestureEnabled: true }} />
            <Stack.Screen name="quick-add" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.95], sheetGrabberVisible: true, sheetCornerRadius: 28, contentStyle: { backgroundColor: colors.bgSurface } }} />
          </Stack>
          <CelebrationHost />
          {/* Automatic Premium popup for Free users; only on main tabs, never mid-task (src/lib/promo-core.ts). */}
          <PremiumPromoHost />
          {/* Confirmations (ask() in src/components/sheet.tsx): one ASCEND dialog on every platform. */}
          <DialogHost />
        </View>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

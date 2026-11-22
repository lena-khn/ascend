import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import { PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans';
import { Unbounded_600SemiBold, Unbounded_700Bold } from '@expo-google-fonts/unbounded';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { CelebrationHost } from '@/components/celebrations';
import { scheduleAll, syncCommunity, syncInbox, useNotificationRouting } from '@/lib/notify';
import { restoreIfEmpty, startSync, useSession } from '@/lib/sync';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bgBase, card: colors.bgSurface, primary: colors.accent, text: colors.textPrimary, border: colors.borderSubtle } };

export default function RootLayout() {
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

  const session = useSession();
  const userId = session?.user.id;
  useEffect(() => {
    if (!hydrated) return;
    const refresh = () => { syncInbox(useApp.getState()); if (userId) syncCommunity(userId).catch(() => {}); };
    refresh();
    const timer = setInterval(refresh, 5 * 60 * 1000); // keeps the inbox live while the app is open
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { scheduleAll(useApp.getState()); refresh(); } });
    return () => { sub.remove(); clearInterval(timer); };
  }, [hydrated, userId]);
  useNotificationRouting();

  // Cloud sync while signed in (no-op until a Supabase project is connected).
  useEffect(() => {
    if (!hydrated || !userId) return;
    let stop = () => {};
    restoreIfEmpty(userId).finally(() => { stop = startSync(userId); });
    return () => stop();
  }, [hydrated, userId]);

  const ready = (fontsLoaded || !!fontError) && hydrated;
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
            <Stack.Screen name="quick-add" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.95], sheetGrabberVisible: true, sheetCornerRadius: 28, contentStyle: { backgroundColor: colors.bgSurface } }} />
          </Stack>
          <CelebrationHost />
        </View>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

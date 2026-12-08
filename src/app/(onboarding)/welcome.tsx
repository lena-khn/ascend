import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EagleMark } from '@/components/eagle';
import { PressScale } from '@/components/motion';
import { Button, tap, Txt } from '@/components/ui';
import { GoogleG, GroundLight, KAEL, STEEL, WelcomeBackdrop, WelcomeHero } from '@/components/welcome-hero';
import { afterSignIn, signInWithGoogle, useAuth, useGoogleEnabled } from '@/lib/session';
import { useApp } from '@/store/app';
import { colors, fonts, radius } from '@/theme';
import { easing } from '@/theme/motion';

/** Content never gets wider than a phone, even on a tablet or desktop browser. */
const MAX_W = 460;

export default function Welcome() {
  // Already signed in (one login for the whole app): never show the sign-up/log-in choice again.
  const auth = useAuth();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const googleOn = useGoogleEnabled();
  const onboarded = useApp((s) => s.profile.onboarded);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const reduce = useReducedMotion();
  const [contentTop, setContentTop] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const shown = useSharedValue(0);

  const colW = Math.min(win.width, MAX_W);
  const colLeft = (win.width - colW) / 2;

  const brandTop = insets.top + 14;
  const brandBottom = brandTop + 22;
  const short = win.height < 700;

  // Size and place Kael from the space the text leaves: the whole head always sits between the
  // brand row and the headline, on short phones (art shrinks a little) and tall ones (art fills).
  const art = (() => {
    const fullH = colW * KAEL.aspect;
    if (contentTop == null) return { w: colW, h: fullH, top: insets.top };
    const roomForHead = contentTop - 20 - (brandBottom + 4); // hair top → chin must fit here
    const h = Math.min(fullH, roomForHead / (KAEL.chin - KAEL.hairTop));
    const w = h / KAEL.aspect;
    const preferred = brandBottom + 26 - KAEL.hairTop * h; // air between the brand row and the hair
    const latest = contentTop - 20 - KAEL.chin * h; // chin clear of the headline
    return { w, h, top: Math.min(preferred, latest) };
  })();
  const artLeft = colLeft + (colW - art.w) / 2;

  const ready = loaded && contentTop != null;
  useEffect(() => {
    if (ready) shown.value = reduce ? 1 : withTiming(1, { duration: 1100, easing: easing.enter });
  }, [ready, reduce, shown]);

  const onContent = useCallback((e: LayoutChangeEvent) => setContentTop(Math.round(e.nativeEvent.layout.y)), []);

  if (auth.status === 'signedIn') return <Redirect href="/" />;

  // One tap: new Google accounts continue to the questions, returning ones go straight in.
  const google = async () => {
    setBusy(true); setError(null);
    try { if (await signInWithGoogle(next ?? null)) afterSignIn(next, onboarded); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const enter = (i: number) => (reduce ? undefined : FadeInDown.delay(450 + i * 90).duration(620).easing(easing.enter));
  // The headline always sets as two balanced lines; its size follows the column width.
  // "Become stronger than" measures 10.1 × the font size; 10.7 leaves room for native font rendering.
  const head = Math.floor(Math.min(38, Math.max(24, (colW - 48) / 10.7)));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase }}>
      <WelcomeBackdrop glowX={win.width / 2} glowY={art.top + art.h * 0.3} glowR={Math.max(colW, 360) * 0.75} />
      <GroundLight width={win.width} y={art.top + art.h * 0.78} />
      <WelcomeHero width={art.w} height={art.h} top={art.top} left={artLeft} shown={shown} onLoad={() => setLoaded(true)} />
      {/* A scrim under the text, so the headline reads cleanly whatever part of the art is behind it. */}
      {contentTop != null && (
        <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)', '#000000', '#000000']}
          locations={[0, 90 / Math.max(win.height - contentTop + 90, 200), 200 / Math.max(win.height - contentTop + 90, 200), 1]}
          style={{ position: 'absolute', left: 0, right: 0, top: contentTop - 90, bottom: 0 }} />
      )}

      {/* Brand: the falcon and the wordmark, quiet, top left, inside the safe area. */}
      <Animated.View entering={reduce ? undefined : FadeIn.delay(250).duration(700)} style={[s.brand, { top: brandTop, left: colLeft + 24 }]}
        accessible accessibilityRole="header" accessibilityLabel="ASCEND">
        <EagleMark size={22} />
        <Txt maxFontSizeMultiplier={1} style={s.wordmark}>ASCEND</Txt>
      </Animated.View>

      {/* Text and actions sit at the bottom, over the part of the art that has already faded to black. */}
      <View style={{ flex: 1, justifyContent: 'flex-end', alignSelf: 'center', width: colW, paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 12) + 12 }}>
        <View onLayout={onContent} style={{ gap: short ? 18 : 24 }}>
          <View style={{ gap: short ? 10 : 12 }}>
            <Animated.View entering={enter(0)} style={s.eyebrow}>
              <View style={s.rule} />
              <Txt v="hudS" color={STEEL} style={{ letterSpacing: 2.2, fontSize: 11 }} maxFontSizeMultiplier={1.1}>YOUR JOURNEY BEGINS HERE</Txt>
            </Animated.View>
            <Animated.View entering={enter(1)}>
              <Txt accessibilityRole="header" maxFontSizeMultiplier={1.1}
                style={{ fontFamily: fonts.bold, fontSize: head, lineHeight: Math.round(head * 1.08), letterSpacing: head * -0.035, color: colors.textPrimary }}>
                {'Become stronger than\nyou were yesterday.'}
              </Txt>
            </Animated.View>
            <Animated.View entering={enter(2)}>
              <Txt v="bodyL" color="#A7ADB8" style={{ fontSize: short ? 14 : 15, lineHeight: short ? 20 : 22, maxWidth: 330 }}>Real effort earns real XP. Level up your life, one day at a time.</Txt>
            </Animated.View>
          </View>

          <Animated.View entering={enter(3)} style={{ gap: 10 }}>
            {error && <Txt v="bodyS" color={colors.danger} center>{error}</Txt>}
            <Button label="Get started" onPress={() => router.push('/sign-up')} />
            {googleOn && (
              <PressScale accessibilityRole="button" accessibilityLabel="Continue with Google" accessibilityState={{ disabled: busy, busy }} disabled={busy}
                onPress={() => { tap(); google(); }} dimTo={0.85} style={[s.google, busy && { opacity: 0.6 }]}>
                <GoogleG size={18} />
                <Txt v="bodyMStrong" numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.semibold, fontSize: 15 }}>
                  {busy ? 'Opening Google…' : 'Continue with Google'}
                </Txt>
              </PressScale>
            )}
            <Button label="I already have an account" kind="ghost" style={{ minHeight: 46 }}
              onPress={() => router.push({ pathname: '/log-in', params: next ? { next } : {} } as never)} />
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rule: { width: 22, height: 1, backgroundColor: STEEL, opacity: 0.7 },
  brand: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 9 },
  wordmark: { fontFamily: fonts.displaySemi, fontSize: 13, lineHeight: 16, letterSpacing: 4.2, color: '#E9EDF4' },
  google: {
    minHeight: 54, paddingVertical: 10, paddingHorizontal: 20, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)',
  },
});

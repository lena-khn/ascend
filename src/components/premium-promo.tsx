import { router, usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Button, Emblem, Row, success, tap, Txt } from '@/components/ui';
import { PREMIUM_BENEFITS, PREMIUM_PRICES } from '@/data/premium';
import { BillingError, loadPlans, purchase, restore, type PlanOffer } from '@/lib/billing';
import { decide, DEFAULT_PROMO_CONFIG, EMPTY_PROMO_STATE, PROMO_SCREENS, recordDismissed, recordShown, type PromoConfig, type PromoState } from '@/lib/promo-core';
import { loadPromoConfig, loadPromoState, promoSession, savePromoState, sellMode, trackPromo } from '@/lib/promo';
import { useAuth } from '@/lib/session';
import { useApp } from '@/store/app';
import { colors, gutter, radius, soft } from '@/theme';
import { duration, easing } from '@/theme/motion';

/**
 * The automatic Premium popup for Free users (rules: src/lib/promo-core.ts, settings: the
 * 'premium_popup' row in public.remote_config). Mounted once in the root layout, above every
 * screen, but it only ever appears on a main tab screen after it has settled, never over a
 * mission, workout, timer, chat, form or payment, and at most once per app session.
 */
export function PremiumPromoHost() {
  const auth = useAuth();
  const signedIn = auth.status === 'signedIn';
  const premium = useApp((s) => !!s.profile.premium);
  const onboarded = useApp((s) => s.profile.onboarded);
  const celebrating = useApp((s) => s.celebrations.length > 0);
  const pathname = usePathname();
  const sell = sellMode();

  const [cfg, setCfg] = useState<PromoConfig | null>(null);
  const cfgRef = useRef<PromoConfig | null>(null);
  const stored = useRef<PromoState | null>(null);
  const [loaded, setLoaded] = useState(0); // bumps when config/state (re)load or a new session starts
  const [open, setOpen] = useState(false);

  // Load the server config and this device's history once signed in; again on every new session.
  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    const load = () => Promise.all([loadPromoConfig(), loadPromoState()]).then(([c, s]) => {
      if (!alive) return;
      stored.current = s;
      cfgRef.current = c;
      setCfg(c);
      setLoaded((n) => n + 1);
    });
    load();
    const stop = promoSession.watch(() => cfgRef.current ?? DEFAULT_PROMO_CONFIG, load);
    return () => { alive = false; stop(); };
  }, [signedIn]);

  // Decide; if allowed, wait for the screen to settle, then check again and show.
  useEffect(() => {
    if (!cfg || !stored.current || open) return;
    const check = () => decide(cfg, stored.current!, {
      now: Date.now(), premium, signedIn, onboarded, canSell: sell !== null,
      onMainScreen: PROMO_SCREENS.has(pathname), busy: celebrating || Keyboard.isVisible(), shownThisSession: promoSession.shown(),
    });
    if (!check().show) return;
    const t = setTimeout(() => {
      if (!check().show || promoSession.shown()) return;
      promoSession.markShown();
      stored.current = recordShown(stored.current!, Date.now());
      savePromoState(stored.current);
      trackPromo('impression', { mode: cfg.mode });
      setOpen(true);
    }, cfg.delaySeconds * 1000);
    return () => clearTimeout(t); // leaving the screen (or anything changing) cancels it
  }, [cfg, loaded, open, premium, signedIn, onboarded, sell, pathname, celebrating]);

  const close = useCallback((how: string) => {
    setOpen(false);
    if (how === 'upgraded') return;
    stored.current = recordDismissed(stored.current ?? EMPTY_PROMO_STATE, Date.now());
    savePromoState(stored.current);
    trackPromo('dismiss', { mode: cfg?.mode, detail: how });
  }, [cfg]);

  // Signing out, or something else navigating away (a notification link), closes it.
  const offScreen = open && (!signedIn || !PROMO_SCREENS.has(pathname));
  useEffect(() => {
    if (!offScreen) return;
    const t = setTimeout(() => close('navigated'), 0); // after the navigation commits
    return () => clearTimeout(t);
  }, [offScreen, close]);

  if (!open || offScreen || !cfg || !sell) return null;
  return <PromoSheet mode={cfg.mode} sell={sell} premium={premium} onClose={close} />;
}

type SheetProps = { mode: PromoConfig['mode']; sell: 'play' | 'test'; premium: boolean; onClose: (how: string) => void };

function PromoSheet({ mode, sell, premium, onClose }: SheetProps) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [offer, setOffer] = useState<PlanOffer | undefined>();
  const [loadingPrice, setLoadingPrice] = useState(sell === 'play');
  const [busy, setBusy] = useState<null | 'buy' | 'restore'>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const store = Platform.OS === 'ios' ? 'the App Store' : 'Google Play';

  // Google Play's localised monthly price.
  useEffect(() => {
    if (sell !== 'play') return;
    let alive = true;
    loadPlans().then((o) => { if (alive) { setOffer(o.monthly); setLoadingPrice(false); } }, (e: Error) => { if (alive) { setError(e.message); setLoadingPrice(false); } });
    return () => { alive = false; };
  }, [sell]);

  // Became Premium some other way (restored on another screen, server sync): nothing left to sell.
  useEffect(() => { if (premium && !done && !busy) onClose('upgraded'); }, [premium, done, busy, onClose]);

  // Android back button closes the popup rather than leaving the screen underneath.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!busy) onClose(done ? 'upgraded' : 'back'); return true; });
    return () => sub.remove();
  }, [busy, done, onClose]);

  const price = offer?.price ?? (sell === 'play' ? (loadingPrice ? '…' : null) : `$${PREMIUM_PRICES.monthly}`);

  const upgrade = async () => {
    trackPromo('upgrade_click', { mode });
    // Development builds without billing: the full Premium sheet handles the (free) test purchase.
    // Also used when Google Play couldn't return the plan here, so the sheet can show why.
    if (sell === 'test' || !offer) {
      onClose('upgraded');
      router.push({ pathname: '/premium', params: { source: 'popup' } } as never);
      return;
    }
    setBusy('buy'); setError(null);
    try {
      const e = await purchase('monthly', offer);
      if (e.premium) { trackPromo('subscribed', { mode, detail: 'monthly' }); success(); setDone(true); }
      else setError('Google Play hasn’t confirmed the payment yet. Premium unlocks as soon as it does.');
    } catch (e) {
      const cancelled = e instanceof BillingError && e.code === 'cancelled';
      trackPromo(cancelled ? 'purchase_cancelled' : 'purchase_failed', { mode, detail: e instanceof BillingError ? e.code : 'error' });
      if (!cancelled) setError((e as Error).message);
    } finally { setBusy(null); }
  };

  const doRestore = async () => {
    trackPromo('restore_click', { mode });
    setBusy('restore'); setError(null);
    try {
      const e = await restore();
      if (e?.premium) { trackPromo('restored', { mode }); success(); setDone(true); }
      else setError('No active ASCEND Premium subscription was found for this account.');
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  const dismiss = (how: string) => { if (busy) return; tap(); onClose(done ? 'upgraded' : how); };
  const compact = height < 700; // small phones: tighter spacing, benefit details hidden
  const maxW = Math.min(width - Math.max(insets.left, insets.right, 12) * 2, 460);

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50 }} accessibilityViewIsModal>
      <Animated.View entering={reduce ? undefined : FadeIn.duration(duration.base)} exiting={reduce ? undefined : FadeOut.duration(duration.fast)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay }}>
        <Pressable style={{ flex: 1 }} onPress={() => dismiss('backdrop')} accessibilityRole="button" accessibilityLabel="Close Premium offer" />
      </Animated.View>

      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 12) }}>
        <Animated.View
          entering={reduce ? undefined : FadeInDown.duration(duration.slow).easing(easing.enter)}
          exiting={reduce ? undefined : FadeOutDown.duration(duration.base).easing(easing.exit)}
          accessibilityRole="none"
          style={[{ width: maxW, maxHeight: '100%', borderRadius: 28, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }, soft]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => dismiss('close')} hitSlop={10}
            style={{ position: 'absolute', top: 12, right: 12, zIndex: 2, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={18} />
          </Pressable>

          {done ? (
            <View style={{ padding: 24, paddingTop: 40, alignItems: 'center', gap: 12 }}>
              <Emblem size={56} />
              <Txt v="hudS" color={colors.success}>PAYMENT VERIFIED</Txt>
              <Txt v="displayM" center>Welcome to Premium</Txt>
              <Txt v="bodyM" color={colors.textSecondary} center>Everything in Premium is unlocked. Manage or cancel any time in {store} → Subscriptions.</Txt>
              <Button label="Continue" onPress={() => onClose('upgraded')} style={{ alignSelf: 'stretch', marginTop: 8 }} />
            </View>
          ) : (
            <>
              <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: compact ? 20 : 28, paddingBottom: 8, gap: compact ? 12 : 16 }}>
                <View style={{ alignItems: 'center', gap: compact ? 6 : 10 }}>
                  <View style={{ width: compact ? 52 : 64, height: compact ? 52 : 64, borderRadius: 20, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center' }}>
                    <Emblem size={compact ? 32 : 40} />
                  </View>
                  <Txt v="hudS" color={colors.textSecondary}>ASCEND PREMIUM</Txt>
                  <Txt v={compact ? 'headingL' : 'displayM'} center accessibilityRole="header">UNLOCK YOUR FULL POTENTIAL</Txt>
                  <Txt v="bodyM" color={colors.textSecondary} center style={{ maxWidth: 320 }}>Take your transformation further with ASCEND Premium.</Txt>
                </View>

                <View style={{ gap: compact ? 8 : 10, padding: 14, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
                  {PREMIUM_BENEFITS.map((b) => (
                    <Row key={b.title} gap={12}>
                      <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}><Icon name={b.icon} size={15} /></View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Txt v="bodyMStrong">{b.title}</Txt>
                        {!compact && <Txt v="caption" color={colors.textTertiary}>{b.body}</Txt>}
                      </View>
                    </Row>
                  ))}
                </View>

                <Row between style={{ paddingHorizontal: 4 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt v="bodyMStrong">Monthly</Txt>
                    <Txt v="caption" color={colors.textTertiary}>Billed every month · cancel any time</Txt>
                  </View>
                  {price && (
                    <Txt v="hudM" accessibilityLabel={`${price} per month`}>
                      {price}<Txt v="caption" color={colors.textTertiary}>/month</Txt>
                    </Txt>
                  )}
                </Row>
              </ScrollView>

              <View style={{ paddingHorizontal: gutter, paddingTop: 10, paddingBottom: 14, gap: 6, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
                {error && <Txt v="bodyS" color={colors.danger} center>{error}</Txt>}
                <Button label={busy === 'buy' ? 'Opening Google Play…' : 'Upgrade to Premium'} disabled={!!busy || (sell === 'play' && loadingPrice)} onPress={upgrade} />
                <Row style={{ justifyContent: 'center', flexWrap: 'wrap' }} gap={2}>
                  {sell === 'play' && (
                    <Pressable onPress={doRestore} disabled={!!busy} hitSlop={6} style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: 'center' }} accessibilityRole="button">
                      <Txt v="bodyS" color={colors.textSecondary}>{busy === 'restore' ? 'Checking…' : 'Restore purchases'}</Txt>
                    </Pressable>
                  )}
                  <Pressable onPress={() => { if (busy) return; trackPromo('upgrade_click', { mode, detail: 'all_plans' }); onClose('upgraded'); router.push({ pathname: '/premium', params: { source: 'popup' } } as never); }}
                    disabled={!!busy} hitSlop={6} style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: 'center' }} accessibilityRole="button">
                    <Txt v="bodyS" color={colors.textSecondary}>See all plans</Txt>
                  </Pressable>
                  <Pressable onPress={() => dismiss('not_now')} disabled={!!busy} hitSlop={6} style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: 'center' }} accessibilityRole="button">
                    <Txt v="bodyS" color={colors.textSecondary}>Not now</Txt>
                  </Pressable>
                </Row>
                <Txt v="caption" color={colors.textTertiary} center>
                  {sell === 'test'
                    ? 'Development build: no money is charged. '
                    : 'No free trial. '}
                  Billed monthly through {store}. Renews automatically until you cancel; cancel any time in {store} → Subscriptions and keep Premium until the paid period ends. Prices may vary by country.
                </Txt>
              </View>
            </>
          )}
        </Animated.View>
      </View>
    </View>
  );
}

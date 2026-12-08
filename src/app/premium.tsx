import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { PANEL, PlayerPortrait } from '@/components/player-portrait';
import { SheetIcon } from '@/components/sheet';
import { Button, Row, success, tap, Txt } from '@/components/ui';
import { auraOf } from '@/data/cosmetics';
import { PREMIUM_BENEFITS, PREMIUM_CONTEXT, PREMIUM_PRICES } from '@/data/premium';
import { BillingError, billingEnabled, loadPlans, purchase, restore, type Plan, type PlanOffer } from '@/lib/billing';
import { prettyDate, dateKey } from '@/lib/dates';
import { TEST_PURCHASES } from '@/lib/flags';
import { openLegal } from '@/lib/legal';
import { trackPromo } from '@/lib/promo';
import { track } from '@/lib/telemetry';
import { useApp } from '@/store/app';
import { colors, gutter } from '@/theme';
import { easing } from '@/theme/motion';

/** There is no free trial configured. If one is added in Play Console, set this to its length in days. */
const TRIAL_DAYS = 0;
const store = Platform.OS === 'ios' ? 'the App Store' : 'Google Play';
const PERIOD: Record<Plan, string> = { monthly: 'month', annual: 'year' };

/** The date the first renewal would be charged if someone subscribed today. */
function firstRenewal(plan: Plan) {
  const d = new Date();
  if (plan === 'annual') d.setFullYear(d.getFullYear() + 1); else d.setMonth(d.getMonth() + 1);
  return prettyDate(dateKey(d));
}

/**
 * ASCEND Premium. Opened only by the person: a Premium feature, the Profile row, the inbox, or the
 * Premium popup. Close is always visible. Nothing here is a countdown, fake discount or trial that
 * doesn't exist, and a purchase only counts once our server has verified it with Google Play.
 */
export default function Premium() {
  const { feature, source } = useLocalSearchParams<{ feature?: string; source?: string }>();
  useEffect(() => { track('premium_view', { feature: feature ?? 'none', source: source ?? 'none' }); }, [feature, source]);
  const fromPopup = source === 'popup';
  const s = useApp();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [plan, setPlan] = useState<Plan>('monthly');
  const [result, setResult] = useState<null | 'verified' | 'pending'>(null);
  const ctx = feature ? PREMIUM_CONTEXT[feature] : undefined;
  // 'play': real Google Play purchase, verified on our server. 'test': development build without
  // billing (no money). 'soon': a build where Premium can't be bought (iPhone, or billing not set up).
  const mode = billingEnabled() ? 'play' : TEST_PURCHASES ? 'test' : 'soon';
  const [offers, setOffers] = useState<Partial<Record<Plan, PlanOffer>>>({});
  const [loading, setLoading] = useState(mode === 'play');
  const [busy, setBusy] = useState<null | 'buy' | 'restore'>(null);
  const [error, setError] = useState<{ title: string; body: string } | null>(null);
  // Measured heights of the text block and the sticky actions; the art takes the rest.
  const [textH, setTextH] = useState(0);
  const [footH, setFootH] = useState(0);
  useEffect(() => {
    if (mode !== 'play') return;
    let alive = true;
    loadPlans().then((o) => { if (alive) { setOffers(o); setLoading(false); } }, (e: Error) => { if (alive) { setError({ title: 'Google Play isn’t reachable', body: e.message }); setLoading(false); } });
    return () => { alive = false; };
  }, [mode]);
  // In a store build, the only price ever shown is Google Play's, in the buyer's currency.
  const playMissing = mode === 'play' && !loading && !offers.monthly && !offers.annual;
  const price = (p: Plan) => offers[p]?.price ?? (mode === 'play' ? (loading ? '…' : '—') : `$${PREMIUM_PRICES[p]}`);
  const close = () => { tap(); if (router.canGoBack()) router.back(); else router.replace('/'); };

  const buy = async () => {
    if (mode === 'test') { s.setPremium(plan); success(); setResult('verified'); return; }
    setBusy('buy'); setError(null);
    track('premium_subscribe_tap', { plan, feature: feature ?? 'none' });
    try {
      const e = await purchase(plan, offers[plan]);
      if (e.premium) { if (fromPopup) trackPromo('subscribed', { surface: 'premium', detail: plan }); success(); setResult('verified'); }
      else setResult('pending');
    } catch (e) {
      const err = e as BillingError;
      if (err.code === 'cancelled') return;
      if (err.code === 'pending') { setResult('pending'); return; }
      setError({ title: err.code === 'signed_out' ? 'Sign in first' : 'The payment didn’t go through', body: err.message });
    } finally { setBusy(null); }
  };
  const doRestore = async () => {
    setBusy('restore'); setError(null);
    try {
      const e = await restore();
      if (e?.premium) { success(); setResult('verified'); }
      else setError({ title: 'Nothing to restore', body: `No active ASCEND Premium subscription was found for this account in ${store}.` });
    } catch (e) { setError({ title: 'Couldn’t restore', body: (e as Error).message }); } finally { setBusy(null); }
  };

  // Fade with a short rise, staggered; Reduce Motion shows the end state.
  const enter = (i: number) => (reduce ? undefined : FadeInUp.withInitialValues({ opacity: 0, transform: [{ translateY: 10 }] }).delay(60 + i * 90).duration(640).easing(easing.enter));

  const CloseButton = (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} hitSlop={10} disabled={busy === 'buy'}
      style={{ position: 'absolute', top: insets.top + 10, right: Math.max(insets.right, gutter) - 6, zIndex: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="x" size={16} color={colors.textSecondary} />
    </Pressable>
  );

  // ---- After the purchase -------------------------------------------------------------------
  if (result) {
    const p = s.profile.premium;
    const verified = result === 'verified';
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top, paddingBottom: insets.bottom + 16, paddingHorizontal: gutter }}>
        <Animated.View entering={reduce ? undefined : FadeIn.duration(420)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, maxWidth: 420, alignSelf: 'center' }}>
          <SheetIcon icon={verified ? 'check' : 'clock'} tone={verified ? 'success' : 'steel'} size={64} />
          <Txt v="hudS" color={verified ? colors.success : colors.steel}>{verified ? (mode === 'test' ? 'TEST PURCHASE · NO CHARGE' : 'PAYMENT VERIFIED') : 'PAYMENT PENDING'}</Txt>
          <Txt v="displayM" center>{verified ? 'Premium is active' : 'Almost there'}</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>
            {verified
              ? `${p?.plan === 'annual' ? 'Yearly' : 'Monthly'} plan. ${p?.willRenew === false ? 'Ends' : 'Renews'} ${prettyDate(p?.renews ?? dateKey())}. It works on every phone you sign in to.`
              : `${store} is still confirming your payment. Premium switches on by itself as soon as it does. You haven’t been charged twice, and there’s nothing else to do.`}
          </Txt>
          {verified && (
            <View style={{ alignSelf: 'stretch', marginTop: 12 }}>
              <Next icon="brain" text="Premium Insights" sub="Progress → Streaks" onPress={() => router.replace('/stats' as never)} />
              <Next icon="crown" text="Equip the Sovereign collection" sub="Your character" onPress={() => router.replace('/character' as never)} />
              <Next icon="plus" text="Add a habit, no limit" sub="Journey" onPress={() => router.replace('/habit/new' as never)} />
            </View>
          )}
        </Animated.View>
        <Button label={verified ? 'Continue' : 'Back to ASCEND'} onPress={() => router.replace('/')} />
        <Txt v="caption" color={colors.textTertiary} center style={{ marginTop: 10 }}>Manage or cancel any time in Profile → Premium or in {store} → Subscriptions.</Txt>
      </View>
    );
  }

  // ---- Upgrade screen -----------------------------------------------------------------------
  // One offer: Kael, a headline, three plain lines, the plan choice and one white button. The art
  // takes whatever height the fixed text and actions leave, so the whole offer fits from 360x640 up.
  const short = height < 720;
  const selling = mode !== 'soon' && !playMissing;
  const plans = (['monthly', 'annual'] as const).filter((p) => mode !== 'play' || offers[p] || loading);
  // The text overlaps the bottom fifth of the art: hero + top inset + text - overlap + 16 = space above the actions.
  const free = height - insets.top - (footH || 200) - (textH || 280) - 16;
  const heroH = Math.round(Math.max(short ? 190 : 240, Math.min(free / 0.8, width * 1.15, 460)));
  // Kael's chin sits at ~30% of the art: keep it above the faded band the text sits on.
  const artH = Math.max(heroH * 1.25, width * 1.56);
  const artTop = Math.min(insets.top - heroH * 0.04, insets.top + heroH * 0.74 - artH * 0.3);
  const moon = auraOf('fx-moonlit');
  const canBuy = mode === 'test' || (mode === 'play' && !!offers[plan]);
  const cta = mode === 'soon'
    ? (Platform.OS === 'ios' ? 'Premium on iPhone is coming soon' : 'Premium isn’t available in this version')
    : busy === 'buy' ? `Opening ${store}…`
      : playMissing ? 'Not available on this device yet'
        : 'Subscribe';
  // The lead line is the feature that brought the person here.
  const lines = [...PREMIUM_BENEFITS].sort((a, b) => Number(b.id === feature) - Number(a.id === feature)).filter((b) => b.id !== 'support').slice(0, 3);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase }}>
      {CloseButton}
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        {/* Hero: your character wearing the Sovereign collection (real Premium items). */}
        <View style={{ height: heroH + insets.top, overflow: 'hidden' }}>
          {/* The panel matches the key art's own near-black, so the art has no visible edge. */}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: PANEL }]} />
          {/* The 2:3 art is always at least as wide as the screen, so its edges never show (as in the wardrobe showcase). */}
          <View style={{ position: 'absolute', top: artTop, alignSelf: 'center' }}>
            <PlayerPortrait height={artH} aura={moon.strength} auraColor={moon.color} motion="breath" base={PANEL} fadeSides />
          </View>
          <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)', '#000000']} locations={[0, 0.55, 1]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: heroH * 0.55 }} />
        </View>

        <View onLayout={(e) => setTextH(Math.round(e.nativeEvent.layout.height))} style={{ marginTop: -Math.round(heroH * 0.2), paddingHorizontal: gutter, gap: short ? 18 : 24, maxWidth: 460, width: '100%', alignSelf: 'center' }}>
          {/* The headline sits only on the faded bottom of the art, never the face. */}
          <Animated.View entering={enter(0)} style={{ gap: 8 }}>
            <Row gap={10}>
              <View style={{ width: 22, height: StyleSheet.hairlineWidth, backgroundColor: colors.steel }} />
              <Txt v="hudS" color={colors.steel}>{ctx?.eyebrow ?? 'ASCEND PREMIUM'}</Txt>
            </Row>
            <Txt v={short ? 'displayM' : 'displayL'} accessibilityRole="header">{ctx?.title ?? 'Know your patterns.\nClimb without limits.'}</Txt>
          </Animated.View>

          {/* What you get: three plain lines. */}
          <Animated.View entering={enter(1)} style={{ gap: short ? 10 : 12 }}>
            {lines.map((b) => (
              <Row key={b.id} gap={12}>
                <Icon name="check" size={14} color={colors.steel} />
                <Txt v="bodyM" color={colors.textSecondary} style={{ flex: 1 }}>{b.line}</Txt>
              </Row>
            ))}
          </Animated.View>

          {/* The plan: one segmented choice. Prices are Google Play's own, in the buyer's currency. */}
          {selling && plans.length > 1 && (
            <Animated.View entering={enter(2)} accessibilityRole="radiogroup"
              style={{ flexDirection: 'row', padding: 4, gap: 4, borderRadius: 16, backgroundColor: colors.bgSurface, borderWidth: 1, borderColor: colors.glassBorder }}>
              {plans.map((p) => {
                const on = plan === p;
                return (
                  <Pressable key={p} onPress={() => { tap(); setPlan(p); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${p === 'monthly' ? 'Monthly' : 'Yearly'}, ${price(p)} per ${PERIOD[p]}`}
                    style={{ flex: 1, minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 1, backgroundColor: on ? colors.bgRaised : 'transparent' }}>
                    <Txt v="bodyMStrong" color={on ? colors.textPrimary : colors.textSecondary}>{p === 'monthly' ? 'Monthly' : 'Yearly'}</Txt>
                    {loading ? <ActivityIndicator size="small" color={colors.textTertiary} />
                      : <Txt v="caption" color={on ? colors.textSecondary : colors.textTertiary} numberOfLines={1}>{price(p)} / {PERIOD[p]}</Txt>}
                  </Pressable>
                );
              })}
            </Animated.View>
          )}
          {selling && plans.length === 1 && (
            <Txt v="bodyMStrong" center>{plans[0] === 'monthly' ? 'Monthly' : 'Yearly'} · {price(plans[0])} / {PERIOD[plans[0]]}</Txt>
          )}

          {mode === 'soon' && (
            <View style={{ gap: 4 }}>
              <Txt v="headingS">Not on sale here yet</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>{Platform.OS === 'ios' ? 'Premium can’t be bought on iPhone yet. If you subscribe on Android, Premium works here too once you sign in.' : 'This version of ASCEND can’t sell Premium yet. Everything else is free to use.'}</Txt>
            </View>
          )}
          {playMissing && !error && (
            <View style={{ gap: 4 }}>
              <Txt v="headingS">Premium isn’t available on this device yet</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>Google Play didn’t return a Premium plan for your account or country. Nothing has been charged. Please try again later.</Txt>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Sticky actions inside the safe area: one button, the store terms, quiet links. */}
      <View onLayout={(e) => setFootH(Math.round(e.nativeEvent.layout.height))} style={{ paddingHorizontal: gutter, paddingTop: 10, paddingBottom: insets.bottom + 6, gap: 8, backgroundColor: colors.bgBase }}>
        <View style={{ maxWidth: 460, width: '100%', alignSelf: 'center', gap: 8 }}>
          {error && (
            <View accessibilityLiveRegion="polite" style={{ gap: 2 }}>
              <Txt v="bodyMStrong" color={colors.danger} center>{error.title}</Txt>
              <Txt v="bodyS" color={colors.textSecondary} center>{error.body} You haven’t been charged for a failed purchase.</Txt>
            </View>
          )}
          <Button label={cta} disabled={!canBuy || !!busy} onPress={buy} />
          {/* Exactly what happens with the money (what the store requires), kept small. */}
          {selling && (
            <Txt v="caption" color={colors.textTertiary} center style={{ lineHeight: 16 }}>
              {mode === 'test' ? 'Test purchase, no money is charged. ' : ''}
              {TRIAL_DAYS > 0 ? `Free for ${TRIAL_DAYS} days, then ${price(plan)} / ${PERIOD[plan]}. ` : `${price(plan)} / ${PERIOD[plan]} via ${store}. `}
              Renews automatically (next on {firstRenewal(plan)}) until you cancel in {store} → Subscriptions. Premium stays to the end of the paid period.
            </Txt>
          )}
          <Row style={{ justifyContent: 'center', flexWrap: 'wrap' }} gap={0}>
            {mode === 'play' && <FooterLink label={busy === 'restore' ? 'Checking…' : 'Restore purchases'} onPress={doRestore} disabled={!!busy} />}
            <FooterLink label="Terms" onPress={() => openLegal('terms')} />
            <FooterLink label="Privacy" onPress={() => openLegal('privacy')} />
          </Row>
        </View>
      </View>
    </View>
  );
}

function FooterLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} hitSlop={6} accessibilityRole="link" style={{ minHeight: 32, paddingHorizontal: 10, justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}>
      <Txt v="caption" color={colors.textSecondary}>{label}</Txt>
    </Pressable>
  );
}

function Next({ icon, text, sub, onPress }: { icon: IconName; text: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderStrong }}>
      <Icon name={icon} size={16} color={colors.textSecondary} />
      <View style={{ flex: 1 }}><Txt v="bodyMStrong">{text}</Txt><Txt v="caption" color={colors.textTertiary}>{sub}</Txt></View>
      <Icon name="chevR" size={14} color={colors.textTertiary} />
    </Pressable>
  );
}

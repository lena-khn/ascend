import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Button, Emblem, Label, Row, tap, Txt } from '@/components/ui';
import { PREMIUM_BENEFITS, PREMIUM_PRICES } from '@/data/premium';
import { BillingError, billingEnabled, loadPlans, purchase, restore, type Plan, type PlanOffer } from '@/lib/billing';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { TEST_PURCHASES } from '@/lib/flags';
import { trackPromo } from '@/lib/promo';
import { useApp } from '@/store/app';
import { colors, fonts, gutter, radius, tint } from '@/theme';
import { easing } from '@/theme/motion';

/** Configured list prices (USD). In store builds the price shown is always Google Play's localised one. */
const PRICES = PREMIUM_PRICES;
/** There is no free trial configured. If one is added in Play Console, set this to its length in days. */
const TRIAL_DAYS = 0;

const FEATURES = {
  programs: { title: 'Training programs', body: 'Structured 4–12 week programs for each hero path, with progression and rest built in.' },
  limits: { title: 'Unlimited habits and goals', body: 'Free includes 5 habits and 3 active goals — plenty to build a solid routine. Premium removes the limits.' },
  insights: { title: 'Deep insights', body: 'Monthly reports, best times of day, and what predicts your missed days.' },
} as const;

const BENEFITS = PREMIUM_BENEFITS; // shared with the Premium popup (src/data/premium.ts)

const COMPARE: [string, string, string][] = [
  ['Habits and goals', '5 · 3', 'Unlimited'],
  ['XP, levels, ranks, streaks', '✓', '✓'],
  ['Community, guilds, rankings', '✓', '✓'],
  ['Challenges', 'Public', '+ Custom'],
  ['Progress reports', 'Weekly', '+ Monthly'],
  ['Training programs', '—', '✓'],
  ['Themes and extras', 'Basic', 'All'],
];

const store = Platform.OS === 'ios' ? 'the App Store' : 'Google Play';

/**
 * ASCEND Premium. A calm sheet, never shown by itself: only when someone taps "See Premium" or a
 * Premium feature. Close is always visible; nothing here is a countdown, fake discount or trial
 * that doesn't exist. A purchase only counts once our server has verified it with Google Play.
 */
export default function Premium() {
  const { feature, source } = useLocalSearchParams<{ feature?: string; source?: string }>();
  const fromPopup = source === 'popup'; // opened from the Premium popup: count the outcome for its conversion
  const s = useApp();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [plan, setPlan] = useState<Plan>('monthly');
  const [confirmed, setConfirmed] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const f = feature && feature in FEATURES ? FEATURES[feature as keyof typeof FEATURES] : null;
  // 'play': real Google Play purchase, verified on our server. 'test': development build without
  // billing (no money). 'soon': store build where billing isn't available (iPhone, or not configured).
  const mode = billingEnabled() ? 'play' : TEST_PURCHASES ? 'test' : 'soon';
  const [offers, setOffers] = useState<Partial<Record<Plan, PlanOffer>>>({});
  const [busy, setBusy] = useState<null | 'buy' | 'restore'>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (mode !== 'play') return;
    let alive = true;
    loadPlans().then((o) => { if (alive) setOffers(o); }, (e: Error) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [mode]);
  /** Store builds show only Google Play's real price; the list price is a placeholder elsewhere. */
  const price = (p: Plan) => offers[p]?.price ?? (mode === 'play' ? '…' : `$${PRICES[p]}`);
  const close = () => { tap(); if (router.canGoBack()) router.back(); else router.replace('/'); };

  const buy = async () => {
    if (mode === 'test') { s.setPremium(plan); setConfirmed(true); return; }
    setBusy('buy'); setError(null);
    try {
      const e = await purchase(plan, offers[plan]);
      if (e.premium && fromPopup) trackPromo('subscribed', { surface: 'premium', detail: plan });
      if (e.premium) setConfirmed(true);
      else setError('Google Play hasn’t confirmed the payment yet. Premium unlocks as soon as it does.');
    } catch (e) {
      if (!(e instanceof BillingError && e.code === 'cancelled')) setError((e as Error).message);
    } finally { setBusy(null); }
  };
  const doRestore = async () => {
    setBusy('restore'); setError(null);
    try {
      const e = await restore();
      if (e?.premium) setConfirmed(true);
      else setError('No active ASCEND Premium subscription was found for this account.');
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  const enter = (i: number) => (reduce ? undefined : FadeInDown.delay(60 + i * 40).duration(320).easing(easing.enter));

  const CloseButton = (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} hitSlop={10}
      style={{ position: 'absolute', top: insets.top + 8, right: Math.max(insets.right, gutter) - 4, zIndex: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="x" size={18} />
    </Pressable>
  );

  // ---- Verified purchase --------------------------------------------------------------------
  if (confirmed) {
    const p = s.profile.premium?.plan ?? plan;
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgBase, paddingTop: insets.top, paddingBottom: insets.bottom + 16, paddingHorizontal: gutter }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <Emblem size={64} />
          <Txt v="hudS" color={colors.success}>{mode === 'test' ? 'TEST PURCHASE' : 'PAYMENT VERIFIED'}</Txt>
          <Txt v="displayM" center>Welcome to Premium</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>
            {p === 'annual' ? `${price('annual')} billed yearly` : `${price('monthly')} billed monthly`}. Renews {prettyDate(s.profile.premium?.renews ?? addDays(dateKey(), p === 'annual' ? 365 : 30))}. Cancel any time in {store} or Profile → Premium; you keep Premium until the end of the paid period.
          </Txt>
          {mode === 'test' && <Txt v="caption" color={colors.textTertiary} center>Development build: no money was charged.</Txt>}
        </View>
        <Button label="Start using Premium" onPress={() => router.replace('/')} />
      </View>
    );
  }

  // ---- Paywall ------------------------------------------------------------------------------
  const cta = mode === 'soon'
    ? (Platform.OS === 'ios' ? 'Premium on iPhone is coming soon' : 'Premium is coming soon')
    : busy === 'buy' ? 'Opening Google Play…' : `Subscribe · ${price(plan)}/${plan === 'annual' ? 'year' : 'month'}`;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase }}>
      {CloseButton}
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingBottom: 24, paddingHorizontal: gutter, gap: 18 }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={enter(0)} style={{ alignItems: 'center', gap: 10 }}>
          <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center', justifyContent: 'center' }}>
            <Emblem size={44} />
          </View>
          <Txt v="hudS" color={colors.textSecondary}>{f ? 'PREMIUM FEATURE' : 'ASCEND PREMIUM'}</Txt>
          <Txt v="displayM" center>{f ? f.title : 'Unlock your next level'}</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center style={{ maxWidth: 340 }}>
            {f ? f.body : 'Free has everything you need to start. Premium adds more room, more structure and deeper insight.'}
          </Txt>
        </Animated.View>

        {/* Benefits */}
        <Animated.View entering={enter(1)} style={{ gap: 12, padding: 16, borderRadius: radius.xxl, backgroundColor: colors.glassCard, borderWidth: 1, borderColor: colors.glassBorder }}>
          {BENEFITS.map((b) => (
            <Row key={b.title} gap={12}>
              <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' }}><Icon name={b.icon} size={17} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="bodyMStrong">{b.title}</Txt>
                <Txt v="caption" color={colors.textTertiary}>{b.body}</Txt>
              </View>
            </Row>
          ))}
        </Animated.View>

        {/* Plans: monthly first. The yearly saving is plain arithmetic on the two real prices. */}
        {mode !== 'soon' && (
          <Animated.View entering={enter(2)} style={{ gap: 10 }} accessibilityRole="radiogroup">
            {(['monthly', 'annual'] as const).map((p) => {
              const on = plan === p;
              return (
                <Pressable key={p} onPress={() => { tap(); setPlan(p); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
                  accessibilityLabel={`${p === 'monthly' ? 'Monthly' : 'Yearly'}, ${price(p)}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.xl, borderWidth: on ? 1.5 : 1, borderColor: on ? colors.accent : colors.borderStrong, backgroundColor: on ? colors.accentSoft : colors.bgSurface }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? colors.accent : colors.textTertiary, alignItems: 'center', justifyContent: 'center' }}>
                    {on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt v="bodyMStrong">{p === 'monthly' ? 'Monthly' : 'Yearly'}</Txt>
                    <Txt v="caption" color={colors.textTertiary} numberOfLines={2}>
                      {p === 'monthly' ? 'Billed every month · cancel any time' : offers.annual ? 'Billed once a year' : `Billed once a year · about $${(PRICES.annual / 12).toFixed(2)}/month`}
                    </Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Txt v="hudM" numberOfLines={1}>{price(p)}</Txt>
                    <Txt v="caption" color={colors.textTertiary}>{p === 'monthly' ? '/month' : '/year'}</Txt>
                  </View>
                </Pressable>
              );
            })}
            {TRIAL_DAYS > 0 && <Txt v="caption" color={colors.textSecondary} center>{TRIAL_DAYS}-day free trial, then the price above. Cancel before it ends and you won’t be charged.</Txt>}
          </Animated.View>
        )}

        {/* Free vs Premium, folded away so the sheet stays short */}
        <Animated.View entering={enter(3)}>
          <Pressable onPress={() => { tap(); setShowCompare(!showCompare); }} accessibilityRole="button" accessibilityState={{ expanded: showCompare }}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40 }}>
            <Txt v="bodyS" color={colors.textSecondary}>{showCompare ? 'Hide' : 'Compare'} Free and Premium</Txt>
            <Icon name="chevD" size={14} color={colors.textSecondary} />
          </Pressable>
          {showCompare && (
            <View style={{ borderRadius: radius.xl, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' }}>
              <Row style={{ paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.bgSurface }}>
                <Txt v="hudS" color={colors.textTertiary} style={{ flex: 1.5 }}>FEATURE</Txt>
                <Label v="hudS" color={colors.textTertiary} center style={{ flex: 1 }}>FREE</Label>
                <Label v="hudS" color={colors.textPrimary} center style={{ flex: 1 }}>PREMIUM</Label>
              </Row>
              {COMPARE.map(([k, a, b]) => (
                <Row key={k} style={{ paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
                  <Txt v="bodyS" style={{ flex: 1.5 }}>{k}</Txt>
                  <Txt v="bodyS" color={colors.textSecondary} center style={{ flex: 1 }}>{a}</Txt>
                  <Txt v="bodyS" center style={{ flex: 1, fontFamily: fonts.semibold }}>{b}</Txt>
                </Row>
              ))}
            </View>
          )}
        </Animated.View>

        <Animated.View entering={enter(4)} style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.xl, backgroundColor: tint('#FFFFFF', 0.03), borderWidth: 1, borderColor: colors.borderSubtle }}>
          <Icon name="shield" size={16} color={colors.textSecondary} />
          <Txt v="caption" color={colors.textSecondary} style={{ flex: 1 }}>Fair by design: Premium never sells XP, ranks or leaderboard places. Your habits, streaks and history stay yours on Free.</Txt>
        </Animated.View>
      </ScrollView>

      {/* Sticky actions inside the safe area: subscribe, restore, terms. */}
      <View style={{ paddingHorizontal: gutter, paddingTop: 12, paddingBottom: insets.bottom + 12, gap: 6, borderTopWidth: 1, borderTopColor: colors.borderSubtle, backgroundColor: colors.bgBase }}>
        {error && <Txt v="bodyS" color={colors.danger} center>{error}</Txt>}
        <Button label={cta} disabled={mode === 'soon' || !!busy || (mode === 'play' && !offers[plan])} onPress={buy} />
        <Row style={{ justifyContent: 'center' }} gap={4}>
          {mode === 'play' && (
            <Pressable onPress={doRestore} disabled={!!busy} hitSlop={6} style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: 'center' }} accessibilityRole="button">
              <Txt v="bodyS" color={colors.textSecondary}>{busy === 'restore' ? 'Checking…' : 'Restore purchases'}</Txt>
            </Pressable>
          )}
          <Pressable onPress={close} hitSlop={6} style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: 'center' }} accessibilityRole="button">
            <Txt v="bodyS" color={colors.textSecondary}>Not now</Txt>
          </Pressable>
        </Row>
        {mode !== 'soon' && (
          <Txt v="caption" color={colors.textTertiary} center>
            {TRIAL_DAYS > 0 ? '' : 'No free trial. '}Billed through {store}. Renews automatically until you cancel; cancel any time in {store} → Subscriptions and keep Premium until the paid period ends. Prices may vary by country.
          </Txt>
        )}
      </View>
    </View>
  );
}

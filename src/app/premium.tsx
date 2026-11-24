import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Emblem, Row, Screen, tap, TopBar, Txt } from '@/components/ui';
import { BillingError, billingEnabled, loadPlans, purchase, restore, type Plan, type PlanOffer } from '@/lib/billing';
import { addDays, dateKey, prettyDate } from '@/lib/dates';
import { TEST_PURCHASES } from '@/lib/flags';
import { useApp } from '@/store/app';
import { colors, glow, radius } from '@/theme';

const PRICES = { monthly: 9.99, annual: 79.99 } as const;
const SAVING = Math.round((1 - PRICES.annual / (PRICES.monthly * 12)) * 100); // 33%

const FEATURES = {
  programs: { title: 'Training programs', body: 'Structured 4–12 week programs for each hero path, with progression and rest built in.', help: 'Clear next steps instead of guessing.' },
  limits: { title: 'Unlimited habits and goals', body: 'Free includes 5 habits and 3 active goals — plenty to build a solid routine. Premium removes the limits.', help: 'Useful once your first habits are automatic and you want to grow.' },
  insights: { title: 'Deep insights', body: 'Monthly reports, best times of day, what predicts your missed days.', help: 'Understand what actually works for you.' },
} as const;

const COMPARE: [string, string, string][] = [
  ['Goals, habits, routines', '5 habits · 3 goals', 'Unlimited'],
  ['Daily planner & tasks', '✓', '✓'],
  ['XP, levels, ranks', '✓', '✓'],
  ['Guilds, servers and rankings', '✓', '✓'],
  ['Challenges & Winter Arc', 'Public ones', '+ Custom & exclusive'],
  ['Progress reports', 'Weekly', 'Weekly, monthly, insights'],
  ['Training programs', '—', '✓'],
  ['Premium rooms', '—', '✓'],
  ['Themes & profile extras', 'Basic', 'All'],
];

export default function Premium() {
  const { feature } = useLocalSearchParams<{ feature?: keyof typeof FEATURES }>();
  const s = useApp();
  const [plan, setPlan] = useState<'annual' | 'monthly'>('annual');
  const [confirmed, setConfirmed] = useState(false);
  const f = feature ? FEATURES[feature] : null;
  // 'play': real Google Play purchase, verified on our server. 'test': development build without
  // billing (no money). 'soon': store build without billing configured.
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
  const price = (p: Plan) => offers[p]?.price ?? `$${PRICES[p]}`;

  const buy = async () => {
    if (mode === 'test') { s.setPremium(plan); setConfirmed(true); return; }
    setBusy('buy'); setError(null);
    try {
      const e = await purchase(plan, offers[plan]);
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
      else setError('No active ASCEND Premium subscription was found for this Google account.');
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  if (confirmed) {
    return (
      <Screen footer={<Button label="Start using Premium" onPress={() => router.replace('/')} />}>
        <View style={{ alignItems: 'center', gap: 14, paddingTop: 120 }}>
          <Emblem size={64} />
          <Txt v="hudS" color={colors.accentLight}>PAYMENT CONFIRMED</Txt>
          <Txt v="displayM" center>Welcome to Premium</Txt>
          <Txt v="bodyM" color={colors.textSecondary} center>{(s.profile.premium?.plan ?? plan) === 'annual' ? `${price('annual')} billed yearly` : `${price('monthly')} billed monthly`}. Renews {prettyDate(s.profile.premium?.renews ?? addDays(dateKey(), plan === 'annual' ? 365 : 30))}. Cancel any time in Google Play → Subscriptions or Profile → Subscription; you keep Premium until then.</Txt>
          {mode === 'test' && <Txt v="caption" color={colors.textTertiary} center>Development build: test purchase, no money charged.</Txt>}
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      footer={mode !== 'soon'
        ? <>
            {error && <Txt v="bodyS" color={colors.danger} center>{error}</Txt>}
            <Button label={busy === 'buy' ? 'Opening Google Play…' : `Continue · ${plan === 'annual' ? `${price('annual')}/year` : `${price('monthly')}/month`}`} disabled={!!busy || (mode === 'play' && !offers[plan])} onPress={buy} />
            {mode === 'play' && <Button label={busy === 'restore' ? 'Checking…' : 'Restore purchases'} kind="ghost" disabled={!!busy} onPress={doRestore} />}
            <Button label="Not now" kind="ghost" onPress={() => router.back()} />
          </>
        : <><Button label="Premium is coming soon" disabled /><Button label="Back" kind="ghost" onPress={() => router.back()} /></>}>
      <TopBar title="" />
      {f ? (
        <View style={{ gap: 8 }}>
          <Txt v="hudS" color={colors.accentLight}>PREMIUM FEATURE</Txt>
          <Txt v="displayM">{f.title}</Txt>
          <Txt v="bodyM" color={colors.textSecondary}>{f.body}</Txt>
          <Txt v="bodyM" color={colors.textSecondary}>{f.help}</Txt>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Txt v="hudS" color={colors.accentLight}>ASCEND PREMIUM</Txt>
          <Txt v="displayM">Unlock your next level.</Txt>
          <Txt v="bodyM" color={colors.textSecondary}>Free helps you start becoming better. Premium helps you build your full potential.</Txt>
        </View>
      )}

      <Row gap={10}>
        {(['annual', 'monthly'] as const).map((p) => {
          const on = plan === p;
          return (
            <Pressable key={p} onPress={() => { tap(); setPlan(p); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={[{ flex: 1, padding: 16, gap: 6, borderRadius: radius.lg, borderWidth: on ? 1.5 : 1, borderColor: on ? colors.accent : colors.borderStrong, backgroundColor: on ? colors.accentSoft : colors.bgSurface }, on && glow]}>
              <Txt v="hudS" color={on ? colors.accentLight : colors.textTertiary}>{p === 'annual' ? `YEARLY · SAVE ${SAVING}%` : 'MONTHLY'}</Txt>
              <Txt v="hudL">{price(p)}</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>{p === 'annual' ? (offers.annual ? 'Billed yearly' : `$${(PRICES.annual / 12).toFixed(2)}/month`) : 'Cancel any time'}</Txt>
            </Pressable>
          );
        })}
      </Row>

      <Card style={{ gap: 0, padding: 0, overflow: 'hidden' }}>
        <Row style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
          <Txt v="hudS" color={colors.textTertiary} style={{ flex: 1.4 }}>FEATURE</Txt>
          <Txt v="hudS" color={colors.textTertiary} style={{ flex: 1 }}>FREE</Txt>
          <Txt v="hudS" color={colors.accentLight} style={{ flex: 1 }}>PREMIUM</Txt>
        </Row>
        {COMPARE.map(([k, a, b]) => (
          <Row key={k} style={{ paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
            <Txt v="bodyS" style={{ flex: 1.4 }}>{k}</Txt>
            <Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{a}</Txt>
            <Txt v="bodyS" style={{ flex: 1 }}>{b}</Txt>
          </Row>
        ))}
      </Card>
      <Card style={{ gap: 6 }}>
        <Row gap={8}><Icon name="shield" size={16} color={colors.textSecondary} /><Txt v="headingS">Fair by design</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Premium never sells XP, ranks or leaderboard spots. Health and safety guidance stays free for everyone.</Txt>
      </Card>
      <Txt v="caption" color={colors.textTertiary} center>Billed through Google Play. Auto-renews until cancelled. Manage or cancel any time in Google Play → Subscriptions or Profile → Subscription. Prices may vary by country.</Txt>
    </Screen>
  );
}

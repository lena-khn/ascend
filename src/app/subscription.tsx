import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ask } from '@/components/sheet';
import { Button, Row, Screen, tap, TopBar, Txt } from '@/components/ui';
import { PREMIUM_PRICES } from '@/data/premium';
import { billingEnabled, manageSubscription, refreshEntitlement, restore } from '@/lib/billing';
import { dateKey, prettyDate } from '@/lib/dates';
import { TEST_PURCHASES } from '@/lib/flags';
import { openLegal } from '@/lib/legal';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const store = Platform.OS === 'ios' ? 'the App Store' : 'Google Play';

/** Your Premium subscription: what you pay, when it renews, how to cancel, and what happens after. */
export default function Subscription() {
  const s = useApp();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const play = billingEnabled();
  const p = s.profile.premium;

  // With Google Play billing, the server entitlement is the truth: refresh it whenever this opens.
  useEffect(() => { if (play) refreshEntitlement().catch(() => {}); }, [play]);

  const doRestore = async () => {
    setBusy(true); setNote(null);
    try {
      const e = await restore();
      setNote(e?.premium ? 'Premium restored on this phone.' : `No active ASCEND Premium subscription was found for this account in ${store}.`);
    } catch (e) { setNote((e as Error).message); } finally { setBusy(false); }
  };

  const links = (
    <Row style={{ justifyContent: 'center', flexWrap: 'wrap' }} gap={0}>
      {play && <TextLink label={busy ? 'Checking…' : 'Restore purchases'} disabled={busy} onPress={doRestore} />}
      <TextLink label="Terms" onPress={() => openLegal('terms')} />
      <TextLink label="Privacy" onPress={() => openLegal('privacy')} />
    </Row>
  );

  if (!p) {
    return (
      <Screen>
        <TopBar title="Subscription" />
        <View style={{ gap: 6, marginTop: 8 }}>
          <Eyebrow />
          <Txt v="displayM" accessibilityRole="header">You’re on Free</Txt>
          <Txt v="bodyM" color={colors.textSecondary}>Everything you need to build discipline. Upgrade only if Premium would really help.</Txt>
        </View>
        <View style={{ gap: 8, marginTop: 8 }}>
          {note && <Txt v="bodyS" color={colors.textSecondary} center>{note}</Txt>}
          <Button label="See Premium" onPress={() => router.push('/premium')} />
          {links}
        </View>
      </Screen>
    );
  }

  const ends = p.willRenew === false;
  const plan = p.plan === 'annual' ? 'Yearly' : 'Monthly';
  const listPrice = `$${PREMIUM_PRICES[p.plan]}`;
  return (
    <Screen>
      <TopBar title="Subscription" />
      <View style={{ gap: 6, marginTop: 8 }}>
        <Eyebrow />
        <Txt v="displayM" accessibilityRole="header">{plan} plan</Txt>
        <Txt v="bodyM" color={ends ? colors.textSecondary : colors.success}>{ends ? 'Renewal off' : 'Active'}</Txt>
      </View>

      {/* The facts, as a plain list. */}
      <View>
        <Line label={ends ? 'Premium ends' : 'Next charge'} value={prettyDate(p.renews)} />
        <Line label="Price" value={play ? `As shown in ${store}` : `${listPrice} / ${p.plan === 'annual' ? 'year' : 'month'}`} />
        <Line label="Member since" value={prettyDate(dateKey(new Date(p.since)))} last />
      </View>

      <Txt v="bodyS" color={colors.textSecondary} style={{ lineHeight: 18 }}>
        {ends
          ? `You won’t be charged again. Premium stays on until ${prettyDate(p.renews)}. `
          : `Cancel any time in ${store} → Subscriptions. You won’t be charged again and keep Premium until ${prettyDate(p.renews)}. `}
        When it ends nothing is deleted: habits, goals, XP, rank, streaks and history all stay. You can’t add past 5 habits or 3 goals, and Premium items swap back to yours. Resubscribe any time and everything comes back.
      </Txt>

      {play ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          <Button label={`Manage in ${store}`} onPress={() => { manageSubscription().catch(() => {}); }} />
          <Txt v="caption" color={colors.textTertiary} center>Switch plan, update your payment method or cancel in {store}.</Txt>
          {note && <Txt v="bodyS" color={colors.textSecondary} center>{note}</Txt>}
        </View>
      ) : TEST_PURCHASES ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          {/* Development builds without billing: local test subscription only, no money involved. */}
          <Button label={p.plan === 'annual' ? 'Switch to monthly' : 'Switch to yearly'} kind="secondary" onPress={() => s.setPremium(p.plan === 'annual' ? 'monthly' : 'annual')} />
          <Button label="Cancel test subscription" kind="ghost" onPress={async () => {
            if (await ask({ title: 'Cancel Premium?', body: `Your XP, rank, communities, habits and history all stay. Nothing is deleted.`, confirm: 'Cancel Premium', cancel: 'Keep Premium', destructive: true, icon: 'crown' })) { s.setPremium(null); router.back(); }
          }} />
          <Txt v="caption" color={colors.textTertiary} center>Development build: this is a test subscription, no money involved.</Txt>
        </View>
      ) : null}
      {links}
    </Screen>
  );
}

function Eyebrow() {
  return (
    <Row gap={10}>
      <View style={{ width: 22, height: StyleSheet.hairlineWidth, backgroundColor: colors.steel }} />
      <Txt v="hudS" color={colors.steel}>ASCEND PREMIUM</Txt>
    </Row>
  );
}

function Line({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <Row between style={{ minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: last ? StyleSheet.hairlineWidth : 0, borderColor: colors.borderStrong }}>
      <Txt v="bodyM" color={colors.textSecondary}>{label}</Txt>
      <Txt v="bodyMStrong">{value}</Txt>
    </Row>
  );
}

function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} hitSlop={6} accessibilityRole="link" style={{ minHeight: 32, paddingHorizontal: 10, justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}>
      <Txt v="caption" color={colors.textSecondary}>{label}</Txt>
    </Pressable>
  );
}

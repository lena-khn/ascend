import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button, Card, Empty, Row, Screen, TopBar, Txt } from '@/components/ui';
import { billingEnabled, manageSubscription, refreshEntitlement, restore } from '@/lib/billing';
import { prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function Subscription() {
  const s = useApp();
  const [confirm, setConfirm] = useState(false);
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
      setNote(e?.premium ? 'Premium restored.' : 'No active ASCEND Premium subscription was found for this Google account.');
    } catch (e) { setNote((e as Error).message); } finally { setBusy(false); }
  };

  if (!p) {
    return (
      <Screen>
        <TopBar title="Subscription" />
        <Empty icon="crown" title="You’re on Free" body="Everything you need to start. Upgrade only if Premium would really help." action="See Premium" onAction={() => router.push('/premium')} />
        {play && <Button label={busy ? 'Checking…' : 'Restore purchases'} kind="ghost" disabled={busy} onPress={doRestore} />}
        {note && <Txt v="bodyS" color={colors.textSecondary} center>{note}</Txt>}
      </Screen>
    );
  }

  const ends = p.willRenew === false;
  return (
    <Screen>
      <TopBar title="Subscription" />
      <Card>
        <Txt v="hudS" color={colors.accentLight}>ASCEND PREMIUM</Txt>
        <Row between><Txt v="headingL">{p.plan === 'annual' ? 'Yearly' : 'Monthly'}</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Member since {new Date(p.since).toLocaleDateString()} · {ends ? 'ends' : 'renews'} {prettyDate(p.renews)}</Txt>
        {ends && <Txt v="bodyS" color={colors.textSecondary}>Renewal is off. You keep Premium until then, and can turn renewal back on in Google Play.</Txt>}
      </Card>

      {play ? (
        <>
          <Button label="Manage in Google Play" kind="secondary" onPress={() => { manageSubscription().catch(() => {}); }} />
          <Txt v="bodyS" color={colors.textSecondary} center>Switch between monthly and yearly, update your payment method or cancel in Google Play. Cancelling keeps Premium until the end of the paid period. Your XP, rank, communities, habits and history always stay.</Txt>
          <Button label={busy ? 'Checking…' : 'Restore purchases'} kind="ghost" disabled={busy} onPress={doRestore} />
          {note && <Txt v="bodyS" color={colors.textSecondary} center>{note}</Txt>}
        </>
      ) : (
        <>
          {/* Development builds without billing: local test subscription only, no money involved. */}
          <Button label={p.plan === 'annual' ? 'Switch to monthly' : 'Switch to yearly · save 33%'} kind="secondary" onPress={() => s.setPremium(p.plan === 'annual' ? 'monthly' : 'annual')} />
          {!confirm ? (
            <Button label="Cancel subscription" kind="ghost" onPress={() => setConfirm(true)} />
          ) : (
            <Card accent={colors.danger}>
              <Txt v="headingS">Cancel Premium?</Txt>
              <Txt v="bodyS" color={colors.textSecondary}>You keep Premium until {prettyDate(p.renews)}. Your XP, rank, communities, habits and history all stay. Nothing is deleted.</Txt>
              <Button label="Yes, cancel renewal" kind="secondary" onPress={() => { s.setPremium(null); router.back(); }} />
              <Button label="Keep Premium" kind="ghost" onPress={() => setConfirm(false)} />
            </Card>
          )}
        </>
      )}
      <Txt v="caption" color={colors.textTertiary} center>Purchases made through Google Play are managed in Google Play → Payments & subscriptions → Subscriptions.</Txt>
    </Screen>
  );
}

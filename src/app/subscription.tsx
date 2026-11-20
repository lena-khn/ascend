import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Card, Empty, Row, Screen, TopBar, Txt } from '@/components/ui';
import { prettyDate } from '@/lib/dates';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

export default function Subscription() {
  const s = useApp();
  const [confirm, setConfirm] = useState(false);
  const p = s.profile.premium;
  if (!p) return <Screen><TopBar title="Subscription" /><Empty icon="crown" title="You’re on Free" body="Everything you need to start. Upgrade only if Premium would really help." action="See Premium" onAction={() => router.push('/premium')} /></Screen>;

  return (
    <Screen>
      <TopBar title="Subscription" />
      <Card>
        <Txt v="hudS" color={colors.accentLight}>ASCEND PREMIUM</Txt>
        <Row between><Txt v="headingL">{p.plan === 'annual' ? 'Yearly · $79.99' : 'Monthly · $9.99'}</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>Member since {new Date(p.since).toLocaleDateString()} · renews {prettyDate(p.renews)}</Txt>
      </Card>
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
      <Txt v="caption" color={colors.textTertiary} center>Purchases made through the App Store or Google Play are managed in that store’s subscription settings.</Txt>
    </Screen>
  );
}

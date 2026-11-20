import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Chip, Row, Screen, SectionHeader, Toggle, TopBar, Txt } from '@/components/ui';
import { FAITHS } from '@/data/content';
import { backendConnected, supabase } from '@/lib/supabase';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

function Line({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row between style={{ paddingVertical: 6 }}>
      <View style={{ flex: 1, gap: 2, paddingRight: 12 }}><Txt v="bodyMStrong">{label}</Txt>{sub && <Txt v="bodyS" color={colors.textTertiary}>{sub}</Txt>}</View>
      <Toggle label={label} value={value} onChange={onChange} />
    </Row>
  );
}

export default function Settings() {
  const s = useApp();
  const [morning, setMorning] = useState(true);
  const [evening, setEvening] = useState(true);
  const [quiet, setQuiet] = useState(true);
  const [dms, setDms] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <Screen>
      <TopBar title="Settings" />
      <SectionHeader title="Privacy" />
      <Card style={{ gap: 4 }}>
        <Line label="Private profile" sub="Hide me from leaderboards and search" value={s.profile.privateProfile} onChange={(v) => s.setProfile({ privateProfile: v })} />
        <Line label="Messages from non-friends" sub="Off keeps strangers out of your inbox" value={dms} onChange={setDms} />
        <Txt v="bodyS" color={colors.textTertiary}>Spiritual practices and journal entries are always private.</Txt>
      </Card>
      <SectionHeader title="Reminders" />
      <Card style={{ gap: 4 }}>
        <Line label="Morning plan" sub={`At ${s.profile.wake}`} value={morning} onChange={setMorning} />
        <Line label="Evening review" sub="At 9:00 PM" value={evening} onChange={setEvening} />
        <Line label="Quiet hours" sub={`No reminders after ${s.profile.sleep}`} value={quiet} onChange={setQuiet} />
        <Txt v="bodyS" color={colors.textTertiary}>No guilt messages. Ever.</Txt>
      </Card>
      <SectionHeader title="Spiritual tradition" />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {FAITHS.map((f) => <Chip key={f} label={f} selected={s.profile.faith === f} onPress={() => s.setProfile({ faith: f })} />)}
      </Row>
      <SectionHeader title="Community safety" />
      <Card style={{ gap: 6 }}>
        <Txt v="bodyS" color={colors.textSecondary}>Be kind. No bullying, humiliation, body-shaming or harmful advice. Tap ··· on any message to block or report; moderators review reports.</Txt>
      </Card>
      <SectionHeader title="Account" />
      <Card style={{ gap: 6 }}>
        <Txt v="bodyS" color={colors.textSecondary}>{backendConnected ? 'Signed in · synced' : 'Saved on this device only. Accounts and sync turn on when the backend is connected.'}</Txt>
        <Button label="Subscription" kind="secondary" onPress={() => router.push('/subscription')} />
        {supabase && <Button label="Log out" kind="ghost" onPress={() => supabase?.auth.signOut()} />}
        {!confirmReset ? <Button label="Delete my data" kind="ghost" onPress={() => setConfirmReset(true)} /> : (
          <Card accent={colors.danger}>
            <Txt v="bodyS">This permanently deletes your habits, goals, XP and journal from this device. It can’t be undone.</Txt>
            <Button label="Delete everything" kind="secondary" onPress={() => { s.resetAll(); router.replace('/welcome'); }} />
            <Button label="Keep my data" kind="ghost" onPress={() => setConfirmReset(false)} />
          </Card>
        )}
      </Card>
    </Screen>
  );
}

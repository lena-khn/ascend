import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Chip, Row, Screen, SectionHeader, Toggle, TopBar, Txt } from '@/components/ui';
import { FAITHS } from '@/data/content';
import { forgetDevice } from '@/lib/e2ee';
import { backendConnected, supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/session';
import { useApp } from '@/store/app';
import { useDraft } from '@/store/onboarding';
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
  const auth = useAuth();
  const session = auth.session;
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <Screen>
      <TopBar title="Settings" />
      <SectionHeader title="Privacy" />
      <Card style={{ gap: 4 }}>
        <Line label="Private profile" sub="Hide me from leaderboards and search" value={s.profile.privateProfile} onChange={(v) => s.setProfile({ privateProfile: v })} />
        <Button label="Public profile & who can message me" kind="secondary" onPress={() => router.push('/public-profile' as never)} />
        <Txt v="bodyS" color={colors.textTertiary}>Spiritual practices and journal entries are always private.</Txt>
      </Card>
      <SectionHeader title="Reminders" />
      <Card style={{ gap: 4 }}>
        <Txt v="bodyS" color={colors.textSecondary}>Morning plan {s.notif.morning} · evening check-in {s.notif.evening} · streak last call {s.notif.cutoff} · quiet {s.prefs.quietStart}–{s.prefs.quietEnd}</Txt>
        <Button label="Notification settings" kind="secondary" onPress={() => router.push('/notification-settings' as never)} />
        <Txt v="bodyS" color={colors.textTertiary}>No guilt messages. Ever.</Txt>
      </Card>
      <SectionHeader title="Coach & motivation" />
      <Card style={{ gap: 8 }}>
        <Txt v="bodyS" color={colors.textSecondary}>Coach tone</Txt>
        <Row gap={8}>{(['direct', 'supportive', 'calm'] as const).map((t) => <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} selected={s.prefs.tone === t} onPress={() => s.setPrefs({ tone: t })} />)}</Row>
        <Line label="Motivational quotes" sub="Show quotes on Home and in reports" value={s.prefs.quotes} onChange={(v) => s.setPrefs({ quotes: v })} />
        <Line label="Calmer celebrations" sub="Skip small XP pop-ups; keep level-ups" value={s.prefs.reduceCelebrations} onChange={(v) => s.setPrefs({ reduceCelebrations: v })} />
        <Line label="Haptics" sub="Small vibrations for taps, completions and level-ups" value={s.prefs.haptics !== false} onChange={(v) => s.setPrefs({ haptics: v })} />
        <Line label="Sounds" sub="Short reward sounds for missions and level-ups (silent when your phone is)" value={s.prefs.sound} onChange={(v) => s.setPrefs({ sound: v })} />
      </Card>
      <SectionHeader title="Home screen" />
      <Card style={{ gap: 4 }}>
        {([['missions', 'Today’s missions'], ['progress', 'Daily progress'], ['goals', 'Your transformation'], ['community', 'Community']] as const).map(([k, l]) => (
          <Line key={k} label={l} value={s.prefs.home[k] !== false} onChange={(v) => s.setPrefs({ home: { ...s.prefs.home, [k]: v } })} />
        ))}
      </Card>
      <SectionHeader title="Spiritual tradition" />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {FAITHS.map((f) => <Chip key={f} label={f} selected={s.profile.faith === f} onPress={() => s.setProfile({ faith: f })} />)}
      </Row>
      <SectionHeader title="Community, privacy & safety" />
      <Card style={{ gap: 8 }}>
        <Txt v="bodyS" color={colors.textSecondary}>Be kind. No bullying, humiliation, body-shaming or harmful advice. Long-press any message or tap ··· on a post to report it; moderators review reports.</Txt>
        <Button label="Profile & privacy" kind="secondary" onPress={() => router.push('/public-profile' as never)} />
        <Button label="Encryption & devices" kind="secondary" onPress={() => router.push('/security' as never)} />
        <Button label="Encrypted backup" kind="secondary" onPress={() => router.push('/backup' as never)} />
        <Button label="Safety, rules & appeals" kind="secondary" onPress={() => router.push('/safety' as never)} />
      </Card>
      <SectionHeader title="Account" />
      <Card style={{ gap: 6 }}>
        <Txt v="bodyS" color={colors.textSecondary}>{!backendConnected ? 'Saved on this device only. Accounts and sync turn on when the backend is connected.' : session ? `Signed in as ${session.user.email ?? 'you'} · backed up` : 'Not signed in. Your progress is saved on this device; log in to back it up.'}</Txt>
        {backendConnected && !session && <Button label="Log in" kind="secondary" onPress={() => router.push('/log-in')} />}
        {s.assessment && <Button label="Update my answers" kind="secondary" onPress={() => { useDraft.getState().load(s.assessment!); router.push('/about'); }} />}
        {s.assessment && <Button label="Training details" kind="secondary" onPress={() => router.push('/assess-fitness' as never)} />}
        {s.assessment && <Button label="Spiritual practice" kind="secondary" onPress={() => router.push('/faith' as never)} />}
        <Button label="Subscription" kind="secondary" onPress={() => router.push('/subscription')} />
        {supabase && session && <Button label="Log out" kind="ghost" onPress={async () => { await auth.signOut(); }} />}
        {!confirmReset ? <Button label={session ? 'Delete my account' : 'Delete my data'} kind="ghost" onPress={() => setConfirmReset(true)} /> : (
          <Card accent={colors.danger}>
            <Txt v="bodyS">{session ? 'This permanently deletes your account, your cloud backup, XP history and chat messages, and everything on this device. It can’t be undone.' : 'This permanently deletes your habits, goals, XP and journal from this device. It can’t be undone.'}</Txt>
            <Button label="Delete everything" kind="secondary" onPress={async () => {
              if (supabase && session) { await forgetDevice(session.user.id).catch(() => {}); await supabase.rpc('delete_my_account'); await auth.signOut(); }
              s.resetAll();
              router.replace('/welcome');
            }} />
            <Button label="Keep my data" kind="ghost" onPress={() => setConfirmReset(false)} />
          </Card>
        )}
      </Card>
    </Screen>
  );
}

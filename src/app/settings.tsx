import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Chip, Row, Screen, SectionHeader, Toggle, TopBar, Txt } from '@/components/ui';
import { FAITHS } from '@/data/content';
import { deleteMyFiles } from '@/lib/account';
import { forgetDevice } from '@/lib/e2ee';
import { openLegal } from '@/lib/legal';
import { forgetAccount } from '@/lib/local-owner';
import { playSound } from '@/lib/sound';
import { track, useAnalyticsEnabled } from '@/lib/telemetry';
import { backendConnected, supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/session';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

const VOLUMES = [{ label: 'Low', v: 0.3 }, { label: 'Medium', v: 0.6 }, { label: 'High', v: 1 }] as const;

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
  const [analytics, setAnalytics] = useAnalyticsEnabled();
  const session = auth.session;
  const [confirmReset, setConfirmReset] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  return (
    <Screen>
      <TopBar title="Settings" />
      <SectionHeader title="Privacy" />
      <Card style={{ gap: 4 }}>
        <Line label="Private profile" sub="Hide me from leaderboards and search" value={s.profile.privateProfile} onChange={(v) => s.setProfile({ privateProfile: v })} />
        <Line label="Share anonymous usage data" sub="Which screens and buttons get used, so we can make ASCEND better. Never your habits, goals, notes, messages or recovery data." value={analytics} onChange={setAnalytics} />
        <Button label="Public profile & who can message me" kind="secondary" onPress={() => router.push('/public-profile' as never)} />
        <Txt v="bodyS" color={colors.textTertiary}>Spiritual practices and journal entries are always private.</Txt>
      </Card>
      <SectionHeader title="Reminders" />
      <Card style={{ gap: 4 }}>
        <Txt v="bodyS" color={colors.textSecondary}>Morning plan {s.notif.morning} · evening check-in {s.notif.evening} · streak last call {s.notif.cutoff} · quiet {s.prefs.quietStart}–{s.prefs.quietEnd}</Txt>
        <Button label="Notification settings" kind="secondary" onPress={() => router.push('/notification-settings' as never)} />
        <Txt v="bodyS" color={colors.textTertiary}>No guilt messages. Ever.</Txt>
      </Card>
      <SectionHeader title="Tone & motivation" />
      <Card style={{ gap: 8 }}>
        <Txt v="bodyS" color={colors.textSecondary}>Message tone</Txt>
        <Row gap={8}>{(['direct', 'supportive', 'calm'] as const).map((t) => <Chip key={t} label={t[0].toUpperCase() + t.slice(1)} selected={s.prefs.tone === t} onPress={() => s.setPrefs({ tone: t })} />)}</Row>
        <Line label="Motivational quotes" sub="Show quotes on Home and in reports" value={s.prefs.quotes} onChange={(v) => s.setPrefs({ quotes: v })} />
        <Line label="Calmer celebrations" sub="Skip small XP pop-ups; keep level-ups" value={s.prefs.reduceCelebrations} onChange={(v) => s.setPrefs({ reduceCelebrations: v })} />
        <Line label="Haptics" sub="Small vibrations for taps, completions and level-ups" value={s.prefs.haptics !== false} onChange={(v) => s.setPrefs({ haptics: v })} />
        <Line label="Sounds" sub="Short reward sounds for missions and level-ups (silent when your phone is)" value={s.prefs.sound} onChange={(v) => s.setPrefs({ sound: v })} />
        {s.prefs.sound && (
          <View accessibilityRole="radiogroup" accessibilityLabel="Sound volume" style={{ gap: 6, paddingBottom: 4 }}>
            <Txt v="bodyS" color={colors.textSecondary}>Volume</Txt>
            <Row gap={8}>
              {VOLUMES.map((x) => {
                const on = Math.abs((s.prefs.soundVolume ?? 0.6) - x.v) < 0.01;
                return <Chip key={x.label} label={x.label} selected={on} onPress={() => { s.setPrefs({ soundVolume: x.v }); track('sound_volume', { level: x.label.toLowerCase() }); setTimeout(() => playSound('complete'), 0); }} />;
              })}
            </Row>
          </View>
        )}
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
        <Button label="Privacy Policy" kind="ghost" onPress={() => openLegal('privacy')} />
        <Button label="Terms of Service" kind="ghost" onPress={() => openLegal('terms')} />
      </Card>
      <SectionHeader title="Account" />
      <Card style={{ gap: 6 }}>
        <Txt v="bodyS" color={colors.textSecondary}>{!backendConnected ? 'Saved on this device only. Accounts and sync turn on when the backend is connected.' : session ? `Signed in as ${session.user.email ?? 'you'} · backed up` : 'Not signed in. Your progress is saved on this device; log in to back it up.'}</Txt>
        {backendConnected && !session && <Button label="Log in" kind="secondary" onPress={() => router.push('/log-in')} />}
        <Button label={s.plan ? 'Edit my plan' : 'Create my plan'} kind="secondary" onPress={() => router.push({ pathname: '/plan-setup', params: { mode: s.plan ? 'edit' : 'create' } } as never)} />
        {s.assessment && <Button label="Training details" kind="secondary" onPress={() => router.push('/plan-details/training' as never)} />}
        {s.assessment && <Button label="Spiritual practice" kind="secondary" onPress={() => router.push('/plan-details/faith' as never)} />}
        <Button label="Subscription" kind="secondary" onPress={() => router.push('/subscription')} />
        {supabase && session && <Button label="Log out" kind="ghost" onPress={async () => { await auth.signOut(); router.replace('/welcome'); }} />}
        {supabase && session && <Txt v="caption" color={colors.textTertiary}>Logging out saves your progress to your account and clears it from this screen. Log back in to see it again.</Txt>}
        {!confirmReset ? <Button label={session ? 'Delete my account' : 'Delete my data'} kind="ghost" onPress={() => setConfirmReset(true)} /> : (
          <Card accent={colors.danger}>
            <Txt v="bodyS">{session ? 'This permanently deletes your account, your cloud backup, XP history and chat messages, and everything on this device. It can’t be undone.' : 'This permanently deletes your habits, goals, XP and journal from this device. It can’t be undone.'}</Txt>
            <Button label={deleting ? 'Deleting…' : 'Delete everything'} kind="secondary" disabled={deleting} onPress={async () => {
              setDeleteError(null);
              if (supabase && session) {
                setDeleting(true);
                // Uploaded files first (they don't cascade), then the account itself. Only clear
                // this phone once the account is really gone.
                await deleteMyFiles(session.user.id).catch(() => {});
                const { error } = await supabase.rpc('delete_my_account');
                if (error) { setDeleting(false); setDeleteError('Couldn’t delete your account right now. Check your connection and try again — nothing was deleted.'); return; }
                await forgetDevice(session.user.id).catch(() => {});
                await auth.signOut().catch(() => {});
                await forgetAccount(session.user.id); // nothing of this account stays on the phone
                setDeleting(false);
              }
              s.resetAll();
              router.replace('/welcome');
            }} />
            {deleteError && <Txt v="bodyS" color={colors.danger}>{deleteError}</Txt>}
            <Button label="Keep my data" kind="ghost" onPress={() => { setConfirmReset(false); setDeleteError(null); }} />
          </Card>
        )}
      </Card>
    </Screen>
  );
}

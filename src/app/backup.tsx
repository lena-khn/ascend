import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Icon } from '@/components/icon';
import { Loading, SignedIn } from '@/components/social';
import { Button, Card, Input, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { backupMode, changePassphrase, disableEncryptedBackup, enableEncryptedBackup, revealRecoveryKey, unlockBackup } from '@/lib/backup';
import { useLoad } from '@/lib/social';
import { applySnapshot, snapshot } from '@/lib/sync';
import { useApp } from '@/store/app';
import { colors } from '@/theme';

/** End-to-end encrypted progress backup: set up, unlock on a new phone, manage. */
export default function Backup() {
  return (
    <Screen>
      <TopBar title="Encrypted backup" />
      <SignedIn>{(me) => <Manage me={me} />}</SignedIn>
    </Screen>
  );
}

function Manage({ me }: { me: string }) {
  const [tick, setTick] = useState(0);
  const mode = useLoad(() => backupMode(me), [me, tick]);
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [recovery, setRecovery] = useState('');
  const [shownKey, setShownKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const onboarded = useApp((s) => s.profile.onboarded);
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true); setNote(null);
    try { await fn(); if (ok) setNote(ok); setPass(''); setPass2(''); setRecovery(''); setTick((t) => t + 1); } catch (e) { setNote((e as Error).message); }
    setBusy(false);
  };
  if (mode.loading) return <Loading />;
  if (mode.error || !mode.data) return <Loading error={mode.error} />;
  const m = mode.data.kind;

  return (
    <>
      <Card style={{ gap: 8 }}>
        <Row gap={10}><Icon name="lock" size={18} color={colors.accentLight} /><Txt v="headingS" style={{ flex: 1 }}>{m === 'plain' ? 'Your backup isn’t end-to-end encrypted' : m === 'locked' ? 'Unlock your encrypted backup' : 'Backup is end-to-end encrypted'}</Txt></Row>
        <Txt v="bodyS" color={colors.textSecondary}>
          {m === 'plain' ? 'Your goals, habits, journal, check-ins and faith settings are backed up so you can restore them on a new phone. Right now they’re protected by access rules, but ASCEND could technically read them. Turn on encryption so only you can.'
            : m === 'locked' ? 'This account’s backup is encrypted. Enter your backup passphrase or recovery key to restore it on this phone. Until then, this phone won’t overwrite it.'
              : 'Your progress is encrypted on this phone before it’s uploaded. ASCEND can’t read it. To restore on a new phone you’ll need your passphrase or recovery key — if you lose both, nobody can recover the backup.'}
        </Txt>
      </Card>

      {shownKey && (
        <Card accent={colors.accent} style={{ gap: 8 }}>
          <Txt v="headingS">Your recovery key</Txt>
          <Txt v="hudM" selectable center style={{ letterSpacing: 1 }}>{shownKey}</Txt>
          <Txt v="bodyS" color={colors.textSecondary}>Write it down or save it in a password manager. It opens your backup if you forget your passphrase. Anyone with it can read your backup. It won’t be shown again unless you enter your passphrase.</Txt>
          <Button label="I’ve saved it" onPress={() => setShownKey(null)} />
        </Card>
      )}

      {m === 'plain' && (
        <>
          <SectionHeader title="Choose a backup passphrase" />
          <Input label="Passphrase (at least 10 characters)" value={pass} onChangeText={setPass} secure />
          <Input label="Repeat it" value={pass2} onChangeText={setPass2} secure />
          <Txt v="caption" color={colors.textTertiary}>Use something different from your account password. A few random words work well.</Txt>
          <Button label={busy ? 'Encrypting…' : 'Turn on encryption'} disabled={busy || pass.length < 10 || pass !== pass2 || !onboarded} onPress={() => run(async () => setShownKey(await enableEncryptedBackup(me, pass, snapshot({ encrypted: true }))), 'Encryption is on. Your backup was replaced with an encrypted one.')} />
          {!onboarded && <Txt v="caption" color={colors.textTertiary}>Finish setting up the app first.</Txt>}
        </>
      )}

      {m === 'locked' && (
        <>
          <Input label="Backup passphrase" value={pass} onChangeText={setPass} secure />
          <Button label={busy ? 'Unlocking…' : 'Unlock with passphrase'} disabled={busy || !pass} onPress={() => run(async () => {
            const snap = await unlockBackup(me, { passphrase: pass });
            if (snap && !useApp.getState().profile.onboarded) { await applySnapshot(me, snap as Record<string, unknown>); router.replace('/'); }
          }, 'Unlocked. Your progress is restored and backups continue encrypted.')} />
          <SectionHeader title="Or use your recovery key" />
          <Input label="Recovery key" value={recovery} onChangeText={setRecovery} placeholder="ABCD-EFGH-…" />
          <Button label="Unlock with recovery key" kind="secondary" disabled={busy || recovery.replace(/[^a-z0-9]/gi, '').length < 52} onPress={() => run(async () => {
            const snap = await unlockBackup(me, { recovery });
            if (snap && !useApp.getState().profile.onboarded) { await applySnapshot(me, snap as Record<string, unknown>); router.replace('/'); }
          }, 'Unlocked.')} />
          <Txt v="caption" color={colors.textTertiary}>Lost both? You can keep using the app from scratch; the old encrypted backup stays locked until you turn encryption off here, which deletes it.</Txt>
          {confirmOff ? (
            <Card accent={colors.danger}>
              <Txt v="bodyS">Delete the locked backup and start a new, unencrypted one from this phone? The old progress can’t be recovered.</Txt>
              <Button label="Delete locked backup" kind="secondary" onPress={() => run(() => disableEncryptedBackup(me, snapshot()), 'Old backup deleted.')} />
              <Button label="Cancel" kind="ghost" onPress={() => setConfirmOff(false)} />
            </Card>
          ) : <Button label="I lost my passphrase and recovery key" kind="ghost" onPress={() => setConfirmOff(true)} />}
        </>
      )}

      {m === 'encrypted' && (
        <>
          <SectionHeader title="Manage" />
          <Input label="Current or new passphrase" value={pass} onChangeText={setPass} secure />
          <Row gap={8}>
            <Button label="Show recovery key" kind="secondary" style={{ flex: 1 }} disabled={busy || !pass} onPress={() => run(async () => setShownKey(await revealRecoveryKey(me, pass)))} />
            <Button label="Set as new passphrase" kind="secondary" style={{ flex: 1 }} disabled={busy || pass.length < 10} onPress={() => run(() => changePassphrase(me, pass), 'Passphrase changed.')} />
          </Row>
          <Txt v="caption" color={colors.textTertiary}>“Show recovery key” needs your current passphrase.</Txt>
          {confirmOff ? (
            <Card accent={colors.danger}>
              <Txt v="bodyS">Turn encryption off? Your next backup will be stored readable by the server again.</Txt>
              <Button label="Turn off encryption" kind="secondary" onPress={() => run(() => disableEncryptedBackup(me, snapshot()), 'Encryption is off.')} />
              <Button label="Keep it on" kind="ghost" onPress={() => setConfirmOff(false)} />
            </Card>
          ) : <Button label="Turn off encryption" kind="ghost" onPress={() => setConfirmOff(true)} />}
        </>
      )}
      {note && <Txt v="bodyS" color={/\.$/.test(note) ? colors.textSecondary : colors.danger} center>{note}</Txt>}
      <View style={{ height: 8 }} />
      <Txt v="caption" color={colors.textTertiary} center>Encryption: XChaCha20-Poly1305 with a random key, wrapped using scrypt from your passphrase. Not yet independently audited.</Txt>
    </>
  );
}

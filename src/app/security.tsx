import { useState } from 'react';
import { View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Loading, SignedIn } from '@/components/social';
import { Button, Card, Row, Screen, SectionHeader, TopBar, Txt } from '@/components/ui';
import { archivedKeyCount, currentDevice, ensureDevice, eraseOldKeys, forgetDevice, keyStorageKind, rotateDeviceKeys } from '@/lib/e2ee';
import { ago, useLoad } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

const WHAT: { icon: IconName; title: string; body: string }[] = [
  { icon: 'lock', title: 'Direct and group chats — end-to-end encrypted', body: 'Messages, photos and files are encrypted on your phone before they’re sent and can only be decrypted on the devices of people in the chat. ASCEND’s servers store scrambled data they can’t read. Moderators and admins can’t read them either.' },
  { icon: 'users', title: 'Groups', body: 'Every message is encrypted separately for each current member’s devices. People removed from a group can’t read anything sent after they leave. People added later can’t read anything sent before they joined.' },
  { icon: 'globe', title: 'Servers, channels, posts, comments, profile and group pictures — not end-to-end encrypted', body: 'These are community spaces. They’re protected in transit (HTTPS/TLS) and by access rules, and only people allowed into a space can see it — but ASCEND can technically access them, and moderators review them when reported.' },
  { icon: 'shield', title: 'Progress backup', body: 'Your backup can be end-to-end encrypted with a passphrase only you know (Settings → Encrypted backup). Until you turn that on, it’s protected by access rules and server encryption, but not end-to-end.' },
  { icon: 'user', title: 'Your profile', body: 'Your name, username and the stats you choose to share are visible to signed-in players (unless your profile is private). Online status, read receipts and typing are under your control. Tasks, journals and faith are never shared.' },
];
const LIMITS = [
  'Metadata isn’t hidden: the server knows who is in a chat, when messages are sent, their approximate size, and reactions (emoji).',
  'The encryption design uses audited building blocks (X25519, XChaCha20-Poly1305, Ed25519, HKDF via the @noble libraries), but the way they’re combined has not yet been independently audited.',
  'It does not yet have the full “forward secrecy” of the Signal Protocol: if someone stole this device’s current key, they could decrypt messages that were sent to it. Rotating keys and erasing old ones below limits this.',
  'Anyone in a chat can screenshot or forward what you send. If your phone is unlocked and in someone else’s hands, they can read your chats.',
  'Public keys come from ASCEND’s server. To rule out a malicious server, compare safety numbers with your contact (Chat info → Show safety number).',
  'On the web, keys are stored in the browser, which is less protected than a phone’s secure storage.',
  'Message search only works on this device, on messages you’ve loaded.',
  'Messages sent before end-to-end encryption launched are marked “not encrypted”.',
  'Push notifications for chats only say “New message” — they never include who sent it or what it says, because pushes pass through Apple or Google.',
];

/** How chats are protected, honestly, and this device's encryption keys. */
export default function Security() {
  return (
    <Screen>
      <TopBar title="Encryption & privacy" />
      {WHAT.map((w) => (
        <Card key={w.title} style={{ gap: 8 }}>
          <Row gap={10}><Icon name={w.icon} size={18} color={colors.accentLight} /><Txt v="headingS" style={{ flex: 1 }}>{w.title}</Txt></Row>
          <Txt v="bodyS" color={colors.textSecondary}>{w.body}</Txt>
        </Card>
      ))}
      <SectionHeader title="Limitations — please read" />
      <Card style={{ gap: 8 }}>{LIMITS.map((l) => <Row key={l} gap={8} style={{ alignItems: 'flex-start' }}><Txt v="bodyS" color={colors.textTertiary}>•</Txt><Txt v="bodyS" color={colors.textSecondary} style={{ flex: 1 }}>{l}</Txt></Row>)}</Card>
      <SectionHeader title="Reporting encrypted messages" />
      <Card><Txt v="bodyS" color={colors.textSecondary}>Because moderators can’t see private chats, reporting is up to you: long-press a message → Report, and choose whether to include the message text. Only what you choose to include is sent.</Txt></Card>
      <SignedIn>{(me) => <Keys me={me} />}</SignedIn>
    </Screen>
  );
}

function Keys({ me }: { me: string }) {
  const [tick, setTick] = useState(0);
  const dev = useLoad(async () => { await ensureDevice(me); return currentDevice(me); }, [me, tick]);
  const devices = useLoad(async () => (await supabase!.rpc('my_devices')).data as { device_id: string; created_at: string; revoked_at: string | null }[] | null, [me, tick]);
  const archived = useLoad(() => archivedKeyCount(me), [me, tick]);
  const [note, setNote] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'erase' | 'forget' | null>(null);
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { setNote(null); setConfirm(null); await fn(); setNote(ok); setTick((t) => t + 1); } catch (e) { setNote((e as Error).message); } };
  const active = (devices.data ?? []).filter((d) => !d.revoked_at);

  return (
    <>
      <SectionHeader title="This device’s keys" />
      {dev.loading ? <Loading /> : dev.error ? <Loading error={dev.error} /> : (
        <Card style={{ gap: 10 }}>
          <Txt v="bodyS" color={colors.textSecondary}>Private keys are stored in: {keyStorageKind}. They never leave this device and are never sent to ASCEND.</Txt>
          <Txt v="caption" color={colors.textTertiary}>Device created {dev.data ? ago(dev.data.created) : '—'} ago · {archived.data ?? 0} older key{archived.data === 1 ? '' : 's'} kept for history · {active.length} active device{active.length === 1 ? '' : 's'} on your account (max 5)</Txt>
          <Button label="Rotate my keys" kind="secondary" icon="refresh" onPress={() => run(() => rotateDeviceKeys(me, { keepOld: true }), 'New keys created. Your contacts will see a “keys changed” notice.')} />
          {confirm === 'erase' ? (
            <Card accent={colors.danger}>
              <Txt v="bodyS">Erase older keys from this device? Messages they protected will no longer open here. This improves forward secrecy and can’t be undone.</Txt>
              <Button label="Erase older keys" kind="secondary" onPress={() => run(() => eraseOldKeys(me), 'Older keys erased.')} />
              <Button label="Cancel" kind="ghost" onPress={() => setConfirm(null)} />
            </Card>
          ) : <Button label="Erase older keys" kind="ghost" disabled={!archived.data} onPress={() => setConfirm('erase')} />}
          {confirm === 'forget' ? (
            <Card accent={colors.danger}>
              <Txt v="bodyS">Sign this device out of encrypted chat? Its keys are deleted, and existing messages can’t be read here any more. Use this before giving away or selling a phone.</Txt>
              <Button label="Sign out of encrypted chat" kind="secondary" onPress={() => run(() => forgetDevice(me), 'This device was signed out of encrypted chat.')} />
              <Button label="Cancel" kind="ghost" onPress={() => setConfirm(null)} />
            </Card>
          ) : <Button label="Sign this device out of encrypted chat" kind="ghost" onPress={() => setConfirm('forget')} />}
          {note && <Txt v="bodyS" color={colors.textSecondary}>{note}</Txt>}
        </Card>
      )}
      <View style={{ height: 8 }} />
      <Txt v="caption" color={colors.textTertiary} center>Your password is handled by our authentication provider and is stored only as a salted hash. All traffic uses HTTPS/TLS.</Txt>
    </>
  );
}

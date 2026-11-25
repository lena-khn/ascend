import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Input, Screen, TopBar, Txt } from '@/components/ui';
import { friendly, isValidEmail, rateLimitWait, RESEND_COOLDOWN } from '@/lib/auth';
import { sendPasswordReset } from '@/lib/session';
import { colors } from '@/theme';

// When the next reset email may be requested. Kept outside the screen so leaving and coming back
// doesn't reset the countdown.
let nextAllowedAt = 0;
const secondsLeft = () => Math.max(0, Math.ceil((nextAllowedAt - Date.now()) / 1000));

/**
 * Forgot password: asks Supabase to email a reset link that opens /reset-password.
 * The answer is the same whether or not the email has an account, so nobody can use this
 * screen to find out who uses ASCEND.
 */
export default function ForgotPassword() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(secondsLeft);

  // Count the cooldown down once a second while it runs.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(secondsLeft()), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async () => {
    setError(null);
    const addr = email.trim();
    if (!addr) { setError('Enter the email you signed up with.'); return; }
    if (!isValidEmail(addr)) { setError('That doesn’t look like an email address. Check for typos.'); return; }
    if (secondsLeft() > 0) { setWait(secondsLeft()); return; }
    setBusy(true);
    try {
      await sendPasswordReset(addr);
      nextAllowedAt = Date.now() + RESEND_COOLDOWN * 1000;
      setWait(secondsLeft());
      setSentTo(addr);
    } catch (e) {
      const m = (e as Error).message ?? '';
      const limited = rateLimitWait(m);
      if (limited !== null) {
        nextAllowedAt = Date.now() + (limited || RESEND_COOLDOWN) * 1000;
        setWait(secondsLeft());
        setError(limited ? 'You just asked for a link. Wait a moment before asking again.' : 'Too many reset emails were sent recently. Wait a few minutes and try again.');
      } else if (/network|fetch|offline|timed? ?out/i.test(m)) {
        setError('You seem to be offline. Check your connection and try again.');
      } else {
        setError(friendly(m) || 'Couldn’t send the email. Try again in a moment.');
      }
    } finally {
      setBusy(false);
    }
  };

  const label = busy ? 'Sending…' : wait > 0 ? `Resend in ${wait}s` : sentTo ? 'Resend link' : 'Send reset link';
  const footer = sentTo
    ? <View style={{ gap: 10 }}>
        <Button label="Back to log in" onPress={() => router.replace({ pathname: '/log-in', params: { email: sentTo } } as never)} />
        <Button label={label} kind="ghost" disabled={busy || wait > 0} onPress={send} />
      </View>
    : <Button label={label} disabled={busy || wait > 0} onPress={send} />;

  return (
    <Screen footer={footer}>
      <TopBar />
      <View style={{ gap: 8 }}>
        <Txt v="displayM">{sentTo ? 'Check your email' : 'Forgot password?'}</Txt>
        <Txt v="bodyM" color={colors.textSecondary}>
          {sentTo
            ? `If an account exists for ${sentTo}, we’ve sent a link to reset its password.`
            : 'Enter the email you use for ASCEND and we’ll send you a link to set a new password.'}
        </Txt>
      </View>
      {sentTo ? (
        <Card>
          <View style={{ gap: 8 }}>
            <Txt v="bodyMStrong">Didn’t get it?</Txt>
            <Txt v="bodyS" color={colors.textSecondary}>Check spam and promotions. Open the link on this device so it can bring you back into the app. The link works once and expires after an hour.</Txt>
            <Txt v="bodyMStrong" color={colors.accentLight} accessibilityRole="button" onPress={() => { setSentTo(null); setError(null); }}>Use a different email</Txt>
          </View>
        </Card>
      ) : (
        <Input label="Email" value={email} onChangeText={(t) => { setEmail(t); if (error) setError(null); }} placeholder="you@example.com" email />
      )}
      {error && <Txt v="bodyS" color={colors.danger} accessibilityLiveRegion="polite">{error}</Txt>}
    </Screen>
  );
}

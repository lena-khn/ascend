/** Plain-language versions of the common sign-in errors. */
export function friendly(m: string) {
  if (/rate limit/i.test(m)) return 'Too many emails were sent recently. Wait a few minutes and try again.';
  if (/already registered|already exists/i.test(m)) return 'That email already has an account. Log in instead.';
  if (/not confirmed/i.test(m)) return 'Confirm your email first — open the link we sent you.';
  if (/invalid login/i.test(m)) return 'Email or password is wrong. If you created your account with Google, use Continue with Google instead — or tap Forgot password to set a password.';
  if (/password/i.test(m) && /least|short|weak/i.test(m)) return 'Use a longer password (at least 8 characters).';
  return m;
}

// ---- Forgot password (pure helpers, unit-tested in tests/auth.test.ts) ---------------------------

/** Same minimum as the Supabase project (Authentication → Email → minimum password length). */
export const MIN_PASSWORD = 8;
/** Seconds to wait before another reset email can be requested (Supabase allows one per email per 60 s). */
export const RESEND_COOLDOWN = 60;

/** A plausible email address (the server does the real check; this only catches typos). */
export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/** What's wrong with a new password and its confirmation, or null when both are fine. */
export function checkNewPassword(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (!password.trim()) return 'A password can’t be only spaces.';
  if (password !== confirm) return 'The two passwords don’t match.';
  return null;
}

/**
 * A rate-limit answer from Supabase, as seconds to wait (0 = limited but no wait given), or null when
 * the error isn't a rate limit. "For security purposes, you can only request this after 42 seconds."
 */
export function rateLimitWait(m: string): number | null {
  const s = /after (\d+) seconds?/i.exec(m);
  if (s) return Number(s[1]);
  if (/rate limit|too many requests|over_email_send_rate_limit/i.test(m)) return 0;
  return null;
}

/** Plain-language versions of the errors a reset link or a new password can produce. */
export function friendlyReset(m: string) {
  if (/expired|invalid.*(link|token|otp)|otp_expired|token.*(not found|invalid)/i.test(m)) return 'This reset link has expired or was already used. Request a new one.';
  if (/code verifier|flow state|different browser/i.test(m)) return 'Open the reset link on the same device and browser where you asked for it, or request a new link here.';
  if (/different from the old|same_password|same as the old/i.test(m)) return 'Choose a password you haven’t used for this account before.';
  if (/session.*missing|not authenticated|auth session/i.test(m)) return 'Your reset link has run out. Request a new one.';
  if (/missing its sign-in details/i.test(m)) return 'This page needs the link from your reset email. Request a new one and open it on this device.';
  if (/weak|pwned|leaked|known to be/i.test(m)) return 'That password is too easy to guess. Try a longer one.';
  return friendly(m);
}

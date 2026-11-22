/** Plain-language versions of the common sign-in errors. */
export function friendly(m: string) {
  if (/rate limit/i.test(m)) return 'Too many emails were sent recently. Wait a few minutes and try again.';
  if (/already registered|already exists/i.test(m)) return 'That email already has an account. Log in instead.';
  if (/not confirmed/i.test(m)) return 'Confirm your email first — open the link we sent you.';
  if (/invalid login/i.test(m)) return 'Email or password is wrong.';
  if (/password/i.test(m) && /least|short|weak/i.test(m)) return 'Use a longer password (at least 8 characters).';
  return m;
}

// One authentication state for the whole app.
//
// AuthProvider (mounted once in the root layout) restores the saved Supabase session at start-up,
// listens for every auth change (sign-in, sign-out, token refresh, other browser tabs), and makes
// sure the signed-in person has a profile row. Every screen reads this shared state through
// useAuth() / useSession() — nothing calls supabase.auth.getSession() on its own any more, so a
// signed-in person is never shown a login prompt while the session is being restored.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession(); // closes the Google popup on web when it lands back here

export type AuthStatus = 'loading' | 'signedIn' | 'signedOut' | 'offline';
export type Profile = { id: string; name: string; username: string | null; email: string | null; avatar_path: string | null; role: string; profile_complete: boolean; created_at: string };
type AuthState = {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  userId: string | null;
  email: string | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

async function loadProfile(): Promise<Profile | null> {
  if (!supabase) return null;
  // Creates the row if it's missing (older accounts, interrupted sign-ups) — never a duplicate.
  const { data, error } = await supabase.rpc('ensure_profile');
  if (error) return null;
  return ((data as Profile[] | null)?.[0]) ?? null;
}

// Where supabase-js keeps the session (its default key for this project).
const SESSION_KEY = (() => {
  try { return `sb-${new URL(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').hostname.split('.')[0]}-auth-token`; } catch { return ''; }
})();

/** The session saved on this device, read directly (used only when a refresh failed for network reasons). */
async function savedSession(): Promise<Session | null> {
  if (!SESSION_KEY) return null;
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    const s = raw ? (JSON.parse(raw) as Session & { currentSession?: Session }) : null;
    return s?.currentSession ?? s; // older supabase-js versions nested it
  } catch { return null; }
}

/** Offline / flaky network, as opposed to a revoked or invalid sign-in. */
function isNetworkError(e: { name?: string; status?: number; message?: string }) {
  return e.name === 'AuthRetryableFetchError' || e.status === 0 || /network|fetch|timed? ?out|offline/i.test(e.message ?? '');
}

const signOutHooks = new Set<(uid: string) => Promise<void>>();
/** Work to do before signing out (e.g. stop push to this phone). */
export function onBeforeSignOut(fn: (uid: string) => Promise<void>) { signOutHooks.add(fn); return () => { signOutHooks.delete(fn); }; }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>(supabase ? 'loading' : 'offline');
  const [profile, setProfile] = useState<Profile | null>(null);
  const uid = session?.user.id ?? null;

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    let retry: ReturnType<typeof setInterval> | null = null;
    // 1) Restore the saved session (refreshing it if the access token expired). If the refresh fails
    //    only because the phone is offline or the network is flaky, keep the saved account signed in
    //    and try again later — never send a signed-in person back to the log-in screen for that.
    const restore = async () => {
      const { data, error } = await supabase!.auth.getSession();
      if (!alive) return;
      if (data.session) {
        if (retry) { clearInterval(retry); retry = null; }
        setSession(data.session); setStatus('signedIn');
        return;
      }
      if (error && isNetworkError(error)) {
        const saved = await savedSession();
        if (!alive) return;
        if (saved?.user?.id) {
          setSession(saved); setStatus('signedIn');
          retry ??= setInterval(restore, 30_000);
          return;
        }
      }
      if (retry) { clearInterval(retry); retry = null; }
      setSession(null); setStatus('signedOut');
    };
    restore();
    // 2) Follow every change, including other tabs and automatic refreshes.
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (!alive) return;
      if (event === 'INITIAL_SESSION') return; // handled by getSession above
      setSession(s);
      setStatus(s ? 'signedIn' : 'signedOut');
    });
    // Coming back to the app is a good moment to retry a refresh that failed while offline.
    const appState = AppState.addEventListener('change', (st) => { if (st === 'active' && retry) restore(); });
    return () => { alive = false; data.subscription.unsubscribe(); appState.remove(); if (retry) clearInterval(retry); };
  }, []);

  // Profile for the signed-in person (created on first sign-in by a database trigger).
  useEffect(() => {
    let alive = true;
    if (uid) loadProfile().then((p) => { if (alive) setProfile(p); });
    return () => { alive = false; };
  }, [uid]);

  const value = useMemo<AuthState>(() => ({
    status, session, user: session?.user ?? null, userId: uid, email: session?.user.email ?? null,
    profile: uid ? profile : null,
    refreshProfile: async () => setProfile(await loadProfile()),
    signOut: async () => {
      if (!supabase) return;
      if (uid) for (const fn of signOutHooks) await fn(uid).catch(() => {});
      await supabase.auth.signOut();
    },
  }), [status, session, uid, profile]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}

/** The current session (shared). Null while restoring or when signed out — check useAuth().status to tell them apart. */
export const useSession = () => useAuth().session;

// ---- Sign-in helpers ---------------------------------------------------------------------------

let providers: Promise<Record<string, boolean>> | null = null;
/** Which sign-in providers are switched on in the Supabase project (public settings endpoint). */
function enabledProviders() {
  providers ??= (async () => {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return {};
    try { const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } }); return ((await r.json()) as { external?: Record<string, boolean> }).external ?? {}; }
    catch { providers = null; return {}; }
  })();
  return providers;
}
/** True when Google sign-in is switched on for this project (so the button is only shown when it works). */
export function useGoogleEnabled() {
  const [on, setOn] = useState(false);
  useEffect(() => { let alive = true; enabledProviders().then((p) => { if (alive) setOn(!!p.google); }); return () => { alive = false; }; }, []);
  return on;
}

/** Where to go after signing in: the page the person wanted, else home (or onboarding if new on this device). */
export function afterSignIn(next: string | null | undefined, onboarded: boolean) {
  const safe = next && next.startsWith('/') && !next.startsWith('//') && !/^\/(log-in|sign-up|auth-callback|forgot-password|reset-password)/.test(next) ? next : null;
  router.replace((safe ?? (onboarded ? '/' : '/about')) as never);
}

/** The URL Supabase sends people back to after Google / email links (must be in the project's redirect allowlist). */
export const callbackUrl = (next?: string | null) => Linking.createURL('/auth-callback', next ? { queryParams: { next } } : undefined);

/**
 * Continue with Google (Supabase OAuth, PKCE).
 *  - Web: the page goes to Google and comes back to /auth-callback, which finishes sign-in.
 *  - iOS/Android: opens a secure browser sheet, then exchanges the returned code here.
 * Resolves true when signed in (native), or never (web redirects away).
 */
export async function signInWithGoogle(next?: string | null): Promise<boolean> {
  if (!supabase) throw new Error('Accounts aren’t connected in this build.');
  const redirectTo = callbackUrl(next);
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } });
    if (error) throw new Error(friendlyOAuth(error.message));
    return false;
  }
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } } });
  if (error || !data?.url) throw new Error(friendlyOAuth(error?.message ?? 'Google sign-in isn’t available right now.'));
  // Catch the return link ourselves too: on Android the browser can report "closed" a moment
  // before the link back into the app arrives, which used to drop a finished Google sign-in.
  let returned: string | null = null;
  const sub = Linking.addEventListener('url', ({ url }) => { if (isAuthReturn(url)) returned = url; });
  try {
    // Match on the bare callback address: Supabase rewrites the query (…?code=…&next=…), so the
    // full redirectTo (…?next=…) never matched and the sheet always reported "closed".
    const res = await WebBrowser.openAuthSessionAsync(data.url, callbackUrl());
    let url: string | null = res.type === 'success' ? res.url : returned;
    for (let i = 0; !url && i < 15; i++) { await new Promise((r) => setTimeout(r, 200)); url = returned; }
    if (!url) return false; // closed or cancelled
    await completeFromUrl(url);
    return true;
  } finally { sub.remove(); }
}

/**
 * Resolves once the app is in the foreground (at most ~3 s later). The link back from the sign-in
 * browser is delivered just before Android resumes the app, and a request sent in that moment can
 * be held back with no time limit.
 */
function whenActive(): Promise<void> {
  if (Platform.OS === 'web' || AppState.currentState === 'active') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { sub.remove(); clearTimeout(timer); resolve(); };
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') done(); });
    const timer = setTimeout(done, 3000);
  });
}

/** A link back into the app carrying a sign-in result (code or error). */
const isAuthReturn = (url: string) => url.includes('auth-callback') && /[?&#](code|error_description)=/.test(url);

// One exchange per code, shared by everyone who sees it (the Google sheet and the /auth-callback
// screen can both receive the same link) — the second caller waits for the first one's result.
const exchanges = new Map<string, Promise<void>>();
/** Finish sign-in from a callback URL (?code=… for PKCE, or #access_token=… for older links). */
export async function completeFromUrl(url: string): Promise<void> {
  if (!supabase) throw new Error('Accounts aren’t connected in this build.');
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const h = new URLSearchParams(hash), q = new URLSearchParams(query);
  const err = h.get('error_description') ?? q.get('error_description');
  if (err) throw new Error(friendlyOAuth(err.replace(/\+/g, ' ')));
  const code = q.get('code');
  if (code) {
    let run = exchanges.get(code);
    if (!run) {
      run = (async () => {
        await whenActive(); // the return link can arrive while Android still treats the app as in the background
        const { error } = await supabase!.auth.exchangeCodeForSession(code);
        if (error) {
          // Already signed in (e.g. another path finished first)? Then all is well.
          const { data } = await supabase!.auth.getSession();
          if (!data.session) throw new Error(friendlyOAuth(error.message));
        }
      })();
      exchanges.set(code, run);
    }
    return run;
  }
  const access = h.get('access_token'), refresh = h.get('refresh_token');
  if (access && refresh) {
    const { error } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh });
    if (error) throw new Error(error.message);
    return;
  }
  throw new Error('This link is missing its sign-in details.');
}

// ---- Forgot password -----------------------------------------------------------------------------

/**
 * Where the reset email sends people: ascend://reset-password in the app, <web origin>/reset-password
 * on the web (exp://…/--/reset-password in Expo Go). Must be in the project's redirect allowlist.
 */
export const passwordResetUrl = () => Linking.createURL('/reset-password');

/**
 * Ask Supabase to email a password-reset link. Resolves the same way whether or not the address has
 * an account (Supabase never says, and neither do we). Throws only for real failures: rate limits,
 * offline, a misconfigured project.
 */
export async function sendPasswordReset(email: string): Promise<void> {
  if (!supabase) throw new Error('Account recovery needs the backend, which isn’t connected in this build.');
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: passwordResetUrl() });
  if (error) throw error;
}

/**
 * Turn a reset link into a recovery session. Handles every link shape Supabase can send:
 *  - ?code=… (PKCE, the default {{ .ConfirmationURL }} template; same device/browser only),
 *  - ?token_hash=…&type=recovery (custom template; works on any device),
 *  - #access_token=… (older implicit links), and ?error_description=… (expired / used links).
 */
export async function completeRecovery(url: string): Promise<void> {
  if (!supabase) throw new Error('Account recovery needs the backend, which isn’t connected in this build.');
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const q = new URLSearchParams(query);
  const tokenHash = q.get('token_hash');
  if (tokenHash && !q.get('error_description')) {
    let run = exchanges.get(tokenHash);
    if (!run) {
      run = (async () => {
        const { error } = await supabase!.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
        if (error) throw new Error(error.message);
      })();
      exchanges.set(tokenHash, run);
    }
    return run;
  }
  return completeFromUrl(url);
}

function friendlyOAuth(m: string) {
  if (/provider is not enabled|Unsupported provider/i.test(m)) return 'Google sign-in isn’t switched on for this app yet.';
  if (/code verifier|flow state/i.test(m)) return 'That sign-in link was opened in a different browser or app. Start the sign-in again here.';
  if (/redirect/i.test(m) && /not allowed|mismatch/i.test(m)) return 'This app address isn’t allowed to receive sign-ins yet (redirect URL not configured).';
  if (/timed? ?out|network request failed|failed to fetch|network/i.test(m)) return 'Couldn’t reach the server to finish signing in. Check your connection and try again.';
  return m;
}

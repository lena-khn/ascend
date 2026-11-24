// ASCEND Premium through Google Play Billing (expo-iap).
//
// Source of truth: the server entitlement in `public.entitlements`, written only by the
// `play-billing` / `play-rtdn` Edge Functions after Google confirms the purchase token. The app's
// `profile.premium` is a mirror of that row, refreshed on sign-in, on return to the app, and after
// every purchase or restore. A purchase the server has not verified never unlocks anything.
//
// Billing is OFF (Premium shows "coming soon") unless all of these hold:
//   * Android development or store build with the expo-iap native module (not Expo Go, not web),
//   * EXPO_PUBLIC_PLAY_BILLING=1 at build time (set it once the Play Console products exist),
//   * a Supabase project is connected.
// Premium never changes XP, levels, ranks or leaderboards.
import * as Crypto from 'expo-crypto';
import { useEffect } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { dateKey } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { useApp } from '@/store/app';

export const PRODUCT_ID = 'ascend_premium';
export const PACKAGE_NAME = 'com.r6studio.ascend';
export type Plan = 'monthly' | 'annual';

type Iap = typeof import('expo-iap');
type Purchase = import('expo-iap').Purchase;

// Loaded lazily: the native module is missing in Expo Go and on the web, and importing it there throws.
let iapModule: Iap | null | undefined;
function iap(): Iap | null {
  if (iapModule !== undefined) return iapModule;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    iapModule = Platform.OS === 'android' ? (require('expo-iap') as Iap) : null;
  } catch {
    iapModule = null;
  }
  return iapModule;
}

/** True when real Play purchases can be made in this build. */
export function billingEnabled() {
  return Platform.OS === 'android' && process.env.EXPO_PUBLIC_PLAY_BILLING === '1' && supabase !== null && iap() !== null;
}

export class BillingError extends Error {
  code: 'cancelled' | 'signed_out' | 'unavailable' | 'pending' | 'verify' | 'store';
  constructor(code: BillingError['code'], message: string) { super(message); this.code = code; }
}

let connecting: Promise<boolean> | null = null;
let buying = false; // the paywall is handling a purchase; the background listener stays out of it
async function connect(): Promise<Iap> {
  const m = iap();
  if (!m || !billingEnabled()) throw new BillingError('unavailable', 'Google Play billing isn’t available in this build.');
  connecting ??= m.initConnection().catch(() => false);
  if (!(await connecting)) { connecting = null; throw new BillingError('unavailable', 'Couldn’t reach Google Play. Check your connection and that you’re signed in to the Play Store.'); }
  return m;
}

export type PlanOffer = { plan: Plan; price: string; offerToken: string };

/** Localised prices and offer tokens for both base plans, straight from Google Play. */
export async function loadPlans(): Promise<Partial<Record<Plan, PlanOffer>>> {
  const m = await connect();
  const products = (await m.fetchProducts({ skus: [PRODUCT_ID], type: 'subs' })) ?? [];
  const out: Partial<Record<Plan, PlanOffer>> = {};
  for (const p of products) {
    if (p.id !== PRODUCT_ID || !('subscriptionOffers' in p) || !p.subscriptionOffers) continue;
    for (const o of p.subscriptionOffers) {
      const plan = o.basePlanIdAndroid as Plan | undefined;
      if ((plan === 'monthly' || plan === 'annual') && o.offerTokenAndroid) {
        // Prefer the plain base-plan offer over promotional ones (those carry their own offer id).
        const plain = !o.id || o.id === plan;
        if (!out[plan] || plain) out[plan] = { plan, price: o.displayPrice, offerToken: o.offerTokenAndroid };
      }
    }
  }
  return out;
}

async function currentUser() {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  if (!data.session) throw new BillingError('signed_out', 'Sign in to your ASCEND account first, so Premium follows you to any phone.');
  return data.session.user.id;
}

type Entitlement = { premium: boolean; plan: Plan | null; status: string; expires_at: string | null; auto_renewing: boolean; since: string | null };

/** Copy the server entitlement into the app. */
function mirror(e: Entitlement | null) {
  const s = useApp.getState();
  if (e?.premium && e.plan && e.expires_at) {
    s.setPremium(e.plan, { since: e.since ? Date.parse(e.since) : Date.now(), renews: dateKey(new Date(e.expires_at)), willRenew: e.auto_renewing });
  } else if (s.profile.premium) {
    s.setPremium(null);
  }
}

/** Read this account's entitlement from the server and mirror it. Returns it (null = none). */
export async function refreshEntitlement(): Promise<Entitlement | null> {
  if (!supabase) return null;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.from('entitlements').select('premium, plan, status, expires_at, auto_renewing, since').eq('user_id', session.user.id).maybeSingle();
  if (error) throw error;
  const e = data as Entitlement | null;
  // The server decides; also respect the clock in case a notification is late.
  const live = e && e.premium && e.expires_at && Date.parse(e.expires_at) > Date.now() ? e : e ? { ...e, premium: false } : null;
  mirror(live);
  return live;
}

/** Ask the server to check one purchase token with Google and record the result. */
async function verify(purchase: Purchase): Promise<Entitlement> {
  if (!purchase.purchaseToken) throw new BillingError('verify', 'Google Play didn’t return a purchase token.');
  const { data, error } = await supabase!.functions.invoke('play-billing', { body: { purchaseToken: purchase.purchaseToken, productId: PRODUCT_ID } });
  if (error) {
    let code = '';
    try { code = (await (error as { context?: Response }).context?.json())?.error ?? ''; } catch { /* not JSON */ }
    if (code === 'wrong_account') throw new BillingError('verify', 'This Google Play subscription belongs to a different ASCEND account. Sign in to that account to use it.');
    if (code === 'billing_not_configured') throw new BillingError('unavailable', 'Premium is coming soon.');
    throw new BillingError('verify', 'We couldn’t confirm the purchase yet. Your payment is safe; tap “Restore purchases” in a moment.');
  }
  return (data as { entitlement: Entitlement }).entitlement;
}

/** Verify on the server, then finish (acknowledge) on the phone. Never finish an unverified purchase. */
async function settle(m: Iap, purchase: Purchase) {
  if (purchase.productId !== PRODUCT_ID) return null;
  if (purchase.purchaseState === 'pending') throw new BillingError('pending', 'Your payment is pending. Premium unlocks as soon as Google Play confirms it.');
  const e = await verify(purchase);
  try { await m.finishTransaction({ purchase, isConsumable: false }); } catch { /* the server already acknowledged it */ }
  mirror(e);
  return e;
}

/** Buy a plan. Resolves with the server entitlement once Google and our server both confirm it. */
export async function purchase(plan: Plan, offer: PlanOffer | undefined): Promise<Entitlement> {
  const uid = await currentUser();
  const m = await connect();
  if (!offer) throw new BillingError('unavailable', 'This plan isn’t available in your country yet.');
  const accountId = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, uid); // ties the token to this account

  buying = true;
  return new Promise<Entitlement>((resolve, reject) => {
    let done = false;
    const finish = (fn: () => void) => { if (done) return; done = true; buying = false; ok.remove(); bad.remove(); fn(); };
    const ok = m.purchaseUpdatedListener((p) => {
      if (p.productId !== PRODUCT_ID) return;
      settle(m, p).then((e) => finish(() => resolve(e!)), (err) => finish(() => reject(err)));
    });
    const bad = m.purchaseErrorListener((err) => {
      const cancelled = m.isUserCancelledError(err);
      finish(() => reject(new BillingError(cancelled ? 'cancelled' : 'store', cancelled ? 'Purchase cancelled.' : (err.message || 'Google Play couldn’t complete the purchase.'))));
    });
    m.requestPurchase({
      type: 'subs',
      request: { google: { skus: [PRODUCT_ID], subscriptionOffers: [{ sku: PRODUCT_ID, offerToken: offer.offerToken }], obfuscatedAccountId: accountId } },
    }).catch((err: Error) => finish(() => reject(new BillingError('store', err.message || 'Google Play couldn’t start the purchase.'))));
  });
}

/** Restore: send every ASCEND subscription Google Play knows on this phone to the server. */
export async function restore(): Promise<Entitlement | null> {
  await currentUser();
  const m = await connect();
  const purchases = (await m.getAvailablePurchases()).filter((p) => p.productId === PRODUCT_ID);
  let firstError: unknown = null;
  for (const p of purchases) {
    try { await settle(m, p); } catch (e) { firstError ??= e; }
  }
  const e = await refreshEntitlement();
  if (!e?.premium && firstError) throw firstError;
  return e;
}

/** Open Google Play's subscription page (change plan, update payment, cancel). */
export async function manageSubscription() {
  const m = iap();
  try {
    if (m) { await m.deepLinkToSubscriptions({ skuAndroid: PRODUCT_ID, packageNameAndroid: PACKAGE_NAME }); return; }
  } catch { /* fall back to the web page */ }
  await Linking.openURL(`https://play.google.com/store/account/subscriptions?sku=${PRODUCT_ID}&package=${PACKAGE_NAME}`);
}

/**
 * Keep the Premium mirror in step with the server while billing is on: on sign-in, on every return
 * to the app, and when Google delivers a purchase outside the paywall (a pending payment that
 * completed, a purchase interrupted by a crash). Signing out removes the mirror.
 */
export function useEntitlementSync(userId: string | null, signedOut: boolean) {
  useEffect(() => {
    if (!billingEnabled()) return;
    if (!userId) { if (signedOut) mirror(null); return; }
    let alive = true;
    const refresh = () => { if (alive) refreshEntitlement().catch(() => {}); };
    // Quietly re-verify anything Google holds for this phone (no prompts, no UI).
    restore().catch(() => {}).finally(refresh);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') refresh(); });
    let listener: { remove(): void } | null = null;
    connect().then((m) => {
      if (!alive) return;
      listener = m.purchaseUpdatedListener((p) => { if (!buying && p.productId === PRODUCT_ID && p.purchaseState === 'purchased') settle(m, p).catch(() => {}); });
    }).catch(() => {});
    return () => { alive = false; sub.remove(); listener?.remove(); };
  }, [userId, signedOut]);
}

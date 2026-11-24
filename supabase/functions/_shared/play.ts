// Google Play Developer API helpers shared by the `play-billing` and `play-rtdn` Edge Functions.
// Plain TypeScript with Web APIs only (fetch, crypto.subtle), so it also runs under Node for tests.
//
// The service-account key lives ONLY in the Supabase secret GOOGLE_PLAY_SERVICE_ACCOUNT (the whole
// JSON key file). It never belongs in the app.

export const PRODUCT_ID = 'ascend_premium';
export const BASE_PLANS = ['monthly', 'annual'] as const;
export type BasePlan = (typeof BASE_PLANS)[number];
export type PlayState = 'pending' | 'active' | 'grace' | 'on_hold' | 'paused' | 'canceled' | 'expired' | 'revoked';

/** The parts of a `purchases.subscriptionsv2` resource we use. */
export type SubscriptionV2 = {
  subscriptionState?: string;
  latestOrderId?: string;
  linkedPurchaseToken?: string;
  acknowledgementState?: string;
  testPurchase?: object;
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
  lineItems?: {
    productId?: string;
    expiryTime?: string;
    autoRenewingPlan?: { autoRenewEnabled?: boolean };
    offerDetails?: { basePlanId?: string; offerId?: string };
  }[];
};

export type Verified = {
  productId: string;
  basePlan: BasePlan | null;
  state: PlayState;
  expiresAt: string | null;
  autoRenewing: boolean;
  linkedPurchaseToken: string | null;
  orderId: string | null;
  acknowledged: boolean;
  test: boolean;
  accountHash: string | null;
};

const STATES: Record<string, PlayState> = {
  SUBSCRIPTION_STATE_PENDING: 'pending',
  SUBSCRIPTION_STATE_ACTIVE: 'active',
  SUBSCRIPTION_STATE_IN_GRACE_PERIOD: 'grace',
  SUBSCRIPTION_STATE_ON_HOLD: 'on_hold',
  SUBSCRIPTION_STATE_PAUSED: 'paused',
  SUBSCRIPTION_STATE_CANCELED: 'canceled',
  SUBSCRIPTION_STATE_EXPIRED: 'expired',
  SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: 'expired',
};

/** Normalise Google's response. Returns null when it is not an ASCEND Premium subscription. */
export function parseSubscription(sub: SubscriptionV2): Verified | null {
  const items = (sub.lineItems ?? []).filter((l) => l.productId === PRODUCT_ID);
  if (!items.length) return null;
  // The line item that runs longest is the one that decides access.
  const item = items.reduce((a, b) => (Date.parse(b.expiryTime ?? '') || 0) > (Date.parse(a.expiryTime ?? '') || 0) ? b : a);
  const plan = item.offerDetails?.basePlanId;
  return {
    productId: PRODUCT_ID,
    basePlan: (BASE_PLANS as readonly string[]).includes(plan ?? '') ? (plan as BasePlan) : null,
    state: STATES[sub.subscriptionState ?? ''] ?? 'expired',
    expiresAt: item.expiryTime ?? null,
    autoRenewing: item.autoRenewingPlan?.autoRenewEnabled === true,
    linkedPurchaseToken: sub.linkedPurchaseToken ?? null,
    orderId: sub.latestOrderId ?? null,
    acknowledged: sub.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    test: sub.testPurchase !== undefined,
    accountHash: sub.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null,
  };
}

/** Whether a verified subscription gives Premium right now. Mirrors private.play_state_entitled in SQL. */
export function isEntitled(v: Pick<Verified, 'state' | 'expiresAt'>, now = Date.now()) {
  return (v.state === 'active' || v.state === 'grace' || v.state === 'canceled') && !!v.expiresAt && Date.parse(v.expiresAt) > now;
}

/** The app sends sha256(user id) as Play's obfuscatedAccountId, so a token can be tied to one account. */
export async function accountHash(userId: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(userId));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// --- Real-time Developer Notifications -------------------------------------------------------

export type Rtdn = {
  packageName?: string;
  subscriptionNotification?: { notificationType?: number; purchaseToken?: string; subscriptionId?: string };
  voidedPurchaseNotification?: { purchaseToken?: string; orderId?: string; productType?: number };
  testNotification?: object;
};

/** Decode a Pub/Sub push body. Returns null for anything malformed. */
export function decodeRtdn(body: unknown): Rtdn | null {
  const data = (body as { message?: { data?: string } } | null)?.message?.data;
  if (typeof data !== 'string') return null;
  try {
    const bin = atob(data);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Rtdn;
  } catch {
    return null;
  }
}

/** SUBSCRIPTION_REVOKED (12) and voided purchases (refunds/chargebacks) end Premium at once. */
export const REVOKED = 12;

// --- Google auth (service account → OAuth access token) -------------------------------------

type ServiceAccount = { client_email: string; private_key: string; token_uri?: string };

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlText = (s: string) => b64url(new TextEncoder().encode(s));

function pemToDer(pem: string) {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}

/** Sign the JWT assertion for Google's token endpoint (RS256). Exported for tests. */
export async function signAssertion(sa: ServiceAccount, nowSec = Math.floor(Date.now() / 1000)) {
  const header = b64urlText(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64urlText(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: sa.token_uri ?? 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600,
  }));
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(sa.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`)));
  return `${header}.${claims}.${b64url(sig)}`;
}

let cached: { token: string; until: number } | null = null;

async function accessToken(saJson: string) {
  if (cached && cached.until > Date.now() + 60_000) return cached.token;
  const sa = JSON.parse(saJson) as ServiceAccount;
  const res = await fetch(sa.token_uri ?? 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: await signAssertion(sa) }),
  });
  if (!res.ok) throw new PlayApiError(`Google auth failed (${res.status})`, res.status);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, until: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

export class PlayApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';

export function playClient(saJson: string, packageName: string) {
  const call = async (path: string, init?: RequestInit) => {
    const res = await fetch(`${API}/${encodeURIComponent(packageName)}/${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${await accessToken(saJson)}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
    if (!res.ok) throw new PlayApiError(`Play API ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status);
    return res.status === 204 ? null : res.json();
  };
  return {
    /** https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2/get */
    getSubscription: (token: string) => call(`purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`) as Promise<SubscriptionV2>,
    /** https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptions/acknowledge */
    acknowledge: (token: string) =>
      call(`purchases/subscriptions/${PRODUCT_ID}/tokens/${encodeURIComponent(token)}:acknowledge`, { method: 'POST', body: '{}' }),
  };
}

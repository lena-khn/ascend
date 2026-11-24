// Unit tests for the Google Play verification helpers used by the play-billing and play-rtdn
// Edge Functions (supabase/functions/_shared/play.ts). Run: npm test
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { describe, test } from 'node:test';

import { accountHash, decodeRtdn, isEntitled, parseSubscription, signAssertion, type SubscriptionV2 } from '../supabase/functions/_shared/play.ts';

const future = new Date(Date.now() + 30 * 86_400_000).toISOString();
const past = new Date(Date.now() - 86_400_000).toISOString();
const sub = (over: Partial<SubscriptionV2> = {}): SubscriptionV2 => ({
  subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
  latestOrderId: 'GPA.1234',
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
  lineItems: [{ productId: 'ascend_premium', expiryTime: future, autoRenewingPlan: { autoRenewEnabled: true }, offerDetails: { basePlanId: 'annual' } }],
  ...over,
});

describe('parseSubscription', () => {
  test('reads plan, state, expiry, renewal and acknowledgement', () => {
    const v = parseSubscription(sub({ testPurchase: {}, externalAccountIdentifiers: { obfuscatedExternalAccountId: 'abc' } }))!;
    assert.equal(v.basePlan, 'annual');
    assert.equal(v.state, 'active');
    assert.equal(v.expiresAt, future);
    assert.equal(v.autoRenewing, true);
    assert.equal(v.acknowledged, false);
    assert.equal(v.test, true);
    assert.equal(v.accountHash, 'abc');
    assert.equal(v.orderId, 'GPA.1234');
  });
  test('maps every Play state', () => {
    const map = {
      SUBSCRIPTION_STATE_PENDING: 'pending', SUBSCRIPTION_STATE_IN_GRACE_PERIOD: 'grace', SUBSCRIPTION_STATE_ON_HOLD: 'on_hold',
      SUBSCRIPTION_STATE_PAUSED: 'paused', SUBSCRIPTION_STATE_CANCELED: 'canceled', SUBSCRIPTION_STATE_EXPIRED: 'expired',
      SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: 'expired', SOMETHING_NEW: 'expired',
    };
    for (const [play, ours] of Object.entries(map)) assert.equal(parseSubscription(sub({ subscriptionState: play }))!.state, ours);
  });
  test('ignores other products and unknown base plans', () => {
    assert.equal(parseSubscription(sub({ lineItems: [{ productId: 'coins', expiryTime: future }] })), null);
    assert.equal(parseSubscription(sub({ lineItems: [{ productId: 'ascend_premium', expiryTime: future, offerDetails: { basePlanId: 'lifetime' } }] }))!.basePlan, null);
  });
});

describe('isEntitled', () => {
  test('active, grace and cancelled-but-paid give Premium until expiry', () => {
    for (const state of ['active', 'grace', 'canceled'] as const) {
      assert.equal(isEntitled({ state, expiresAt: future }), true);
      assert.equal(isEntitled({ state, expiresAt: past }), false);
    }
  });
  test('pending, on hold, paused, expired and revoked never do', () => {
    for (const state of ['pending', 'on_hold', 'paused', 'expired', 'revoked'] as const) assert.equal(isEntitled({ state, expiresAt: future }), false);
  });
});

describe('decodeRtdn', () => {
  test('decodes a Pub/Sub push body', () => {
    const payload = { packageName: 'com.r6studio.ascend', subscriptionNotification: { notificationType: 3, purchaseToken: 't', subscriptionId: 'ascend_premium' } };
    const body = { message: { data: Buffer.from(JSON.stringify(payload)).toString('base64') }, subscription: 'projects/x/subscriptions/y' };
    assert.deepEqual(decodeRtdn(body), payload);
  });
  test('rejects malformed bodies', () => {
    assert.equal(decodeRtdn(null), null);
    assert.equal(decodeRtdn({ message: {} }), null);
    assert.equal(decodeRtdn({ message: { data: '!!!not base64 json' } }), null);
  });
});

describe('service-account auth', () => {
  test('signs a valid RS256 assertion for the androidpublisher scope', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const jwt = await signAssertion({ client_email: 'billing@proj.iam.gserviceaccount.com', private_key: pem }, 1_700_000_000);
    const [h, c, s] = jwt.split('.');
    const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
    assert.equal(claims.scope, 'https://www.googleapis.com/auth/androidpublisher');
    assert.equal(claims.aud, 'https://oauth2.googleapis.com/token');
    assert.equal(claims.exp - claims.iat, 3600);
    assert.equal(verify('sha256', Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s, 'base64url')), true);
  });
  test('account hash is sha256 hex of the user id', async () => {
    assert.equal(await accountHash('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

// Supabase Edge Function: Google Play Real-time Developer Notifications (Pub/Sub push).
// Keeps Premium in step with renewals, cancellations, grace periods, holds, pauses, refunds and
// revocations without waiting for the app to open.
//
// Pub/Sub push endpoint:  https://<ref>.supabase.co/functions/v1/play-rtdn?secret=<RTDN_SECRET>
// Deploy WITHOUT Supabase JWT checks (Pub/Sub cannot send one):
//   npx supabase functions deploy play-rtdn --no-verify-jwt
// Secrets: GOOGLE_PLAY_SERVICE_ACCOUNT, RTDN_SECRET, optional PLAY_PACKAGE_NAME.
//
// A notification is only a hint. Its token is always re-checked with the Google Play Developer
// API, so a forged notification can at most trigger a harmless re-check.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { decodeRtdn, parseSubscription, PlayApiError, playClient, REVOKED } from '../_shared/play.ts';

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('RTDN_SECRET');
  const given = new URL(req.url).searchParams.get('secret') ?? '';
  if (!secret || !same(given, secret)) return new Response('forbidden', { status: 403 });
  const sa = Deno.env.get('GOOGLE_PLAY_SERVICE_ACCOUNT');
  if (!sa) return new Response('billing not configured', { status: 503 });
  const packageName = Deno.env.get('PLAY_PACKAGE_NAME') ?? 'com.r6studio.ascend';

  const n = decodeRtdn(await req.json().catch(() => null));
  // Malformed, other apps and Play Console "test notification": acknowledge so Pub/Sub stops retrying.
  if (!n || (n.packageName && n.packageName !== packageName) || n.testNotification) return new Response('ok');

  const token = n.subscriptionNotification?.purchaseToken ?? n.voidedPurchaseNotification?.purchaseToken;
  if (!token) return new Response('ok');
  const revoked = n.subscriptionNotification?.notificationType === REVOKED || !!n.voidedPurchaseNotification;

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: owner } = await admin.rpc('billing_token_owner', { p_token: token });
  // Not linked to an account yet (the app has not verified it). The app does that on its next
  // launch through "restore", so there is nothing to update here.
  if (!owner) return new Response('ok');

  let v;
  try {
    v = parseSubscription(await playClient(sa, packageName).getSubscription(token));
  } catch (e) {
    const status = e instanceof PlayApiError ? e.status : 0;
    if (status === 404 || status === 410) v = null; // gone: treat as ended
    else { console.error('play-rtdn verify', e); return new Response('retry', { status: 500 }); } // Pub/Sub retries
  }

  const { error } = await admin.rpc('billing_apply_play', {
    p_user: owner, p_token: token, p_product: v?.productId ?? 'ascend_premium', p_base_plan: v?.basePlan ?? null,
    p_state: revoked ? 'revoked' : (v?.state ?? 'expired'), p_expires: v?.expiresAt ?? null,
    p_auto_renewing: revoked ? false : (v?.autoRenewing ?? false), p_linked_token: v?.linkedPurchaseToken ?? null,
    p_order_id: v?.orderId ?? null, p_acknowledged: v?.acknowledged ?? false, p_test: v?.test ?? false,
  });
  if (error) { console.error('play-rtdn apply', error); return new Response('retry', { status: 500 }); }
  return new Response('ok');
});

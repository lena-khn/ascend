// Supabase Edge Function: verifies a Google Play subscription purchase and records the user's
// Premium entitlement. The app calls it after a purchase and on "Restore purchases".
//
//   POST /functions/v1/play-billing   (Authorization: Bearer <user's Supabase session JWT>)
//   body: { "purchaseToken": "...", "productId": "ascend_premium" }
//
// Deploy with the legacy JWT check off; this function resolves the caller from their own session
// token below and returns 401 otherwise:  npx supabase functions deploy play-billing --no-verify-jwt
// Secrets:  GOOGLE_PLAY_SERVICE_ACCOUNT  the service-account JSON key (whole file contents)
//           PLAY_PACKAGE_NAME            optional, defaults to com.r6studio.ascend
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
//
// The token is always checked with Google before anything is granted. What the app says about the
// purchase (plan, price, state) is ignored.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { accountHash, isEntitled, parseSubscription, PlayApiError, playClient, PRODUCT_ID } from '../_shared/play.ts';

const json = (body: unknown, status = 200) => Response.json(body, { status });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const sa = Deno.env.get('GOOGLE_PLAY_SERVICE_ACCOUNT');
  if (!sa) return json({ error: 'billing_not_configured' }, 503);
  const packageName = Deno.env.get('PLAY_PACKAGE_NAME') ?? 'com.r6studio.ascend';

  // Who is calling? Resolved from their own session token, never from the request body.
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: auth, error: authError } = await admin.auth.getUser(jwt);
  if (authError || !auth.user) return json({ error: 'not_signed_in' }, 401);
  const uid = auth.user.id;

  let body: { purchaseToken?: unknown; productId?: unknown };
  try { body = await req.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const token = typeof body.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
  if (!token || token.length > 4096) return json({ error: 'bad_request' }, 400);
  if (body.productId !== undefined && body.productId !== PRODUCT_ID) return json({ error: 'unknown_product' }, 400);

  const play = playClient(sa, packageName);
  let v;
  try {
    v = parseSubscription(await play.getSubscription(token));
  } catch (e) {
    const status = e instanceof PlayApiError ? e.status : 0;
    // 400/404/410: Google does not know this token for our app. Anything else: try again later.
    if (status === 400 || status === 404 || status === 410) return json({ error: 'invalid_purchase' }, 400);
    console.error('play-billing verify', e);
    return json({ error: 'verify_failed' }, 502);
  }
  if (!v) return json({ error: 'unknown_product' }, 400);

  // The app tags purchases with sha256(user id). If the tag is there it must be this user.
  if (v.accountHash && v.accountHash !== (await accountHash(uid))) return json({ error: 'wrong_account' }, 403);

  const { data: ent, error } = await admin.rpc('billing_apply_play', {
    p_user: uid, p_token: token, p_product: v.productId, p_base_plan: v.basePlan, p_state: v.state,
    p_expires: v.expiresAt, p_auto_renewing: v.autoRenewing, p_linked_token: v.linkedPurchaseToken,
    p_order_id: v.orderId, p_acknowledged: v.acknowledged, p_test: v.test,
  });
  if (error) {
    if (error.code === '42501') return json({ error: 'wrong_account' }, 403);
    console.error('play-billing apply', error);
    return json({ error: 'save_failed' }, 500);
  }

  // Acknowledge within 3 days or Google refunds automatically. The app also finishes the
  // transaction; doing it here as well means a crash in the app cannot cost the user their purchase.
  if (isEntitled(v) && !v.acknowledged) {
    try {
      await play.acknowledge(token);
      await admin.rpc('billing_mark_acknowledged', { p_token: token });
    } catch (e) {
      console.warn('play-billing acknowledge', e);
    }
  }

  return json({ entitlement: ent });
});

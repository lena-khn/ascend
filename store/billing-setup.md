# ASCEND Premium: Google Play billing setup

## Status (8 Dec 2026)
- **Not live yet.** The production `play-billing` function answers `billing_not_configured`: the Supabase secret `GOOGLE_PLAY_SERVICE_ACCOUNT` is missing (steps 4–5), so no purchase can be verified yet.
- `eas.json` now sets `EXPO_PUBLIC_PLAY_BILLING=1` for the `preview` and `production` profiles, so step 8's flag is already done. Builds from now on show Google Play's real price and the Subscribe button **only if** Google Play returns the `ascend_premium` plan. Otherwise Premium says it isn't available yet and the Premium popup never appears.
- Still yours to do: steps 1, 3, 4, 5 (secrets), 6 and 7. Then build, upload to Internal testing, and buy as a license tester.
- iPhone: there is no App Store build or Apple In-App Purchase yet. iPhone shows "coming soon" and never sells.

The code is ready. Premium stays **"coming soon"** in every build until you finish the steps below and
build with `EXPO_PUBLIC_PLAY_BILLING=1`. Only you can do these steps, because they involve your Google
accounts and payments profile. Never put the service-account key in the app or in git.

## How it works
- App: `expo-iap` (Google Play Billing) → `src/lib/billing.ts`, `src/app/premium.tsx`, `src/app/subscription.tsx`.
- Product `ascend_premium`, with base plans `monthly` ($9.99) and `annual` ($79.99).
- After a purchase, the app sends only the purchase token to the Edge Function `play-billing`. That function checks the token with the Google Play Developer API, acknowledges it, and writes `public.entitlements`. The app's Premium comes from that row.
- Renewals, cancellations, grace periods, holds, refunds and revocations come in through Real-time Developer Notifications (Pub/Sub). They go to the `play-rtdn` function, which re-checks each one with Google.
- Users can read only their own entitlement and can never write it (RLS, tested in `tests/db/billing.test.mjs`). Premium never affects XP, ranks or leaderboards.

## Checklist (in order)

1. **Payments profile.** In Play Console → Setup → Payments profile, create or link a payments profile. You enter your bank and tax details there yourself.
2. **Upload a build that includes billing.** Play only lets you create subscriptions after an app bundle that has the billing library is uploaded.
   `npx eas-cli@latest build --platform android --profile production`. Upload the `.aab` to **Internal testing**. A first build without the env flag is fine.
3. **Create the subscription.** Go to Play Console → Monetize with Play → Products → Subscriptions → Create subscription:
   - Product ID: `ascend_premium` (exactly this; it can't be changed later). Name: ASCEND Premium.
   - Base plan `monthly`: auto-renewing, billing period 1 month, price $9.99 (let Play convert other countries' prices).
   - Base plan `annual`: auto-renewing, billing period 1 year, price $79.99.
   - Activate both base plans. Grace period and account hold are optional but recommended (the server handles both).
4. **Google Cloud service account.** Do this in the Google Cloud project that's linked to Play Console. Play Console → Setup → API access shows or links it.
   - Enable the **Google Play Android Developer API** in Google Cloud Console → APIs & Services.
   - Create a service account (e.g. `ascend-billing`) and then a **JSON key** for it.
   - In Play Console → Users and permissions → Invite new users, add the service-account email. Give it app access to ASCEND with **View financial data** and **Manage orders and subscriptions**. It can take up to 24 hours to start working.
5. **Supabase: deploy the backend.** ✅ Done on 25 Nov 2026 through the dashboard, because the CLI account can't manage ASCEND. The migration was run in the SQL editor. `play-billing` and `play-rtdn` were deployed in the browser editor with `play.ts` next to `index.ts` (import `./play.ts`), and the legacy JWT check is **off** for both. `play-billing` checks the caller itself, and `play-rtdn` uses `RTDN_SECRET`. What's still left is the secrets (Dashboard → Edge Functions → Secrets): `GOOGLE_PLAY_SERVICE_ACCOUNT` (the whole JSON key) and `RTDN_SECRET`. With a CLI account that can manage ASCEND, the equivalent commands are:
   ```
   npx supabase link --project-ref pjboihymcwdunfifnwcb
   npx supabase db push
   npx supabase secrets set GOOGLE_PLAY_SERVICE_ACCOUNT="$(cat path/to/key.json)"
   npx supabase secrets set RTDN_SECRET=<long random string>
   npx supabase functions deploy play-billing --no-verify-jwt
   npx supabase functions deploy play-rtdn --no-verify-jwt
   ```
   Then delete the downloaded key file from your computer, or keep it somewhere safe outside the project.
6. **Real-time Developer Notifications.**
   - Google Cloud → Pub/Sub → create the topic `play-billing`. Grant `google-play-developer-notifications@system.gserviceaccount.com` the **Pub/Sub Publisher** role on it.
   - Create a **push** subscription on the topic with the endpoint `https://pjboihymcwdunfifnwcb.supabase.co/functions/v1/play-rtdn?secret=<RTDN_SECRET>`.
   - Play Console → Monetize with Play → Monetization setup → Real-time developer notifications: enter `projects/<gcp-project-id>/topics/play-billing`. Choose "Subscriptions, voided purchases and all one-time products", then **Send test notification**.
7. **License tester.** Play Console → Setup → License testing: add the Gmail account on your test phone and set the response to `RESPOND_NORMALLY`. Test purchases on that account are free, and renewals are sped up (a monthly plan renews every 5 minutes).
8. **Turn billing on and test on the internal track.**
   - Add `"EXPO_PUBLIC_PLAY_BILLING": "1"` to the `env` of the `production` (and `preview`) profiles in `eas.json`, or set it as an EAS environment variable. Then build again, raise `versionCode`, and upload to **Internal testing**.
   - Install it from the opt-in link on the tester phone. It must come from Play: sideloaded and Expo Go builds can't buy. Sign in to ASCEND, open Premium, buy monthly, and check that Premium unlocks. In Supabase, check `public.entitlements`.
   - Then test cancel via Manage in Google Play (Premium stays until expiry), Restore purchases after reinstalling, and a refund from Play Console → Order management (Premium ends within a minute through RTDN).
9. **Store listing and Data safety.** Mention the subscription in the description. In Data safety, add Financial info → Purchase history (collected, required, app functionality), since entitlement status is stored on your server. Payment details are handled by Google, not by ASCEND.

## Notes
- If an account is deleted, its entitlement is deleted too, but the **Google Play subscription keeps billing** until the user cancels it in Play. Tell users this on the delete-account screen and page.
- A Play subscription is tied to the ASCEND account that bought it (Play's `obfuscatedAccountId` = sha256 of the user id). Another account can't claim it.
- Development builds without the env flag keep the free "test purchase" flow for UI work. Store builds without it show "Premium is coming soon".

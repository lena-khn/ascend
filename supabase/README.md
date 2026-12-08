# ASCEND backend (Supabase)

Everything the community needs on the server lives here: database schema, security rules (RLS),
functions, storage buckets, realtime authorization, and the push-notification sender.
The live project (`pjboihymcwdunfifnwcb`) already has all migrations below applied.

## Contents

| Path | What it is |
|---|---|
| `migrations/20261121000000_init.sql` | Core tables (habits, XP with daily cap, check-ins…), RLS |
| `migrations/20261122000000_sync.sql` | Private progress backup, profile trigger, account deletion |
| `migrations/20261123000000_community.sql` | Leagues, rankings, friends, guilds, feed, servers, events, DMs |
| `migrations/20261124000000_community_live.sql` | E2EE chat storage + device keys, groups/roles, receipts, notifications, moderation/appeals, rate limits, storage buckets, realtime topics, challenges |
| `migrations/20261125000000_community_extras.sql` | Push queue, profile/group pictures, video posts, user-created servers, ranking alerts, encrypted backups |
| `migrations/20261126000000_realtime_private.sql` | Private per-user realtime topics |
| `migrations/20261127000000_auth_profiles.sql` | One profile per account (email or Google), `ensure_profile()` |
| `migrations/20261128000000_challenges.sql` | Member-created challenges: check-ins, shared streaks, leaderboards, teams, proof review, rewards with caps, announcements, reports |
| `migrations/20261129000000_launch_hardening.sql` | Spam checks, automatic temporary mute, quiet hours for pushes, faster leaderboards, access tightening |
| `migrations/20261201000000_challenge_xp_gate.sql` | Creating a challenge unlocks at 2,500 server-checked XP (joining stays free; moderators and official challenges exempt) |
| `migrations/20261202000000_premium_billing.sql` | Premium entitlements from Google Play: private purchase tokens, `public.entitlements` (read own, never writable by users) |
| `migrations/20261203000000_rankings_today.sql` … `20261208000000_streak_groups.sql` | Today rankings, Quit Counter, Premium popup, XP sources, unique usernames, streak-gated groups |
| `migrations/20261209000000_app_telemetry.sql` | Usage analytics and error reports: write-only tables, rate limits, 400-day retention, founder reports in `private.*` |
| `migrations/20261211000000_identity_points.sql` | Social picture choice (photo or character), public character look, ASCEND Points (derived from verified XP, levels and challenge badges), Character Shop catalog and purchases — applied live 2026-12-07 |
| `migrations/20261212000000_signup_username.sql` | Choose your username at sign-up (still unique for everyone; falls back to a generated one if taken), `username_free()` for signed-out visitors — applied live 2026-12-07 |
| `functions/push/` | Edge Function that sends queued push notifications through Expo |
| `functions/play-billing/` | Verifies a Play purchase token with the Google Play Developer API and records the entitlement |
| `functions/play-rtdn/` | Real-time Developer Notifications (Pub/Sub push): renewals, cancellations, refunds |

Security design and limits: [`../SECURITY.md`](../SECURITY.md). Feature/test report: [`../COMMUNITY_REPORT.md`](../COMMUNITY_REPORT.md).

## Set up a project from scratch

1. Create a Supabase project. Put its URL and **publishable** key in `.env` (see `.env.example`).
   Never put the service-role key in the app.
2. Apply the migrations in order — either paste each file into the SQL editor, or with the CLI:
   ```bash
   npx supabase link --project-ref <your-ref>
   npx supabase db push
   ```
3. Dashboard settings:
   - Realtime → Settings: turn **off** “Allow public access to channels”.
   - Authentication → URL Configuration → Redirect URLs: `ascend://**`, `exp://**`, `http://localhost:*/**` (any local port)
     and your production web address. (These cover `/auth-callback` and `/reset-password`; see “Password reset” below.)
   - Authentication → Sign In / Providers → Email: minimum password length 8.
   - Password reset email: see “Password reset” below.
   - Google (optional): create a Google Cloud OAuth *Web* client with redirect URI
     `https://<your-ref>.supabase.co/auth/v1/callback`, then enable Google in Supabase with its ID and secret.
4. First admin: `update public.profiles set role = 'admin' where id = '<user id>';`
5. Optional: enable `pg_cron` for hourly ranking alerts:
   `select cron.schedule('ascend-rank-alerts', '7 * * * *', 'select public.rank_check_all()');`
6. Push notifications (optional): `npx supabase functions deploy push --no-verify-jwt`,
   `npx supabase secrets set PUSH_SECRET=<random>`, enable `pg_net`, then
   `insert into private.app_config values ('push_url', 'https://<ref>.supabase.co/functions/v1/push'), ('push_secret', '<same>');`

7. Premium billing (Google Play): follow [`../store/billing-setup.md`](../store/billing-setup.md).

## Password reset (forgot password)

How it works: Log in → **Forgot password?** opens `/forgot-password`, which calls
`supabase.auth.resetPasswordForEmail(email, { redirectTo })` (`sendPasswordReset` in `src/lib/session.tsx`).
`redirectTo` is `Linking.createURL('/reset-password')`:

| Where | Redirect the email link returns to |
|---|---|
| Installed app (dev build / store) | `ascend://reset-password?code=…` |
| Web | `<web origin>/reset-password?code=…` (e.g. `http://localhost:8081/reset-password`) |
| Expo Go | `exp://<host>/--/reset-password?code=…` |

`/reset-password` exchanges the one-time code (PKCE; `PASSWORD_RECOVERY` event), asks for the new password
twice (8+ characters), calls `supabase.auth.updateUser({ password })` and leaves the person signed in.
The screen always says “if an account exists, we sent a link”, so it never reveals which emails have accounts.
No database tables, migrations or Edge Functions are involved — it's all Supabase Auth.

Dashboard steps (Authentication):

1. **URL Configuration → Site URL**: your production web address (e.g. `https://<your web domain>`).
   Supabase falls back to it when a redirect isn't allowed, so a wrong value sends people to the wrong place.
2. **URL Configuration → Redirect URLs** — add (or keep, if the wildcards above are there):
   - `ascend://reset-password` (or `ascend://**`)
   - `http://localhost:8081/reset-password` (or `http://localhost:8081/**`) for local web
   - `https://<your web domain>/reset-password` for production web
   - `exp://**` while testing in Expo Go
3. **Emails → Reset password**: subject `Reset your ASCEND password`, body from
   [`templates/recovery.html`](templates/recovery.html). Keep `{{ .ConfirmationURL }}` as the link.
   *Alternative that works across devices:* use
   `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery` as the link instead; `/reset-password`
   verifies that with `verifyOtp` (needs an `https` redirect, since mail apps often won't open `ascend://` links directly).
4. **Emails → SMTP Settings**: the built-in mailer only sends a few emails per hour and only to team members.
   Set up custom SMTP (Resend, Postmark, SES…) before launch, then raise **Rate Limits → emails per hour**.
5. **Sign In / Providers → Email**: minimum password length 8 (the app checks 8 as well). Optional: “Secure password change”
   and leaked-password protection — the app shows a friendly message for both.

Supabase limits a reset email to one per address per 60 s; the app shows a matching resend countdown and
handles the 429 “rate limit” answers.

## Reading your analytics and error reports

The app writes usage events and error reports to `public.app_events` and `public.app_errors`
(nothing personal: event names, screen names without ids, short codes; see the migration).
Users can't read them. In **Supabase → SQL editor**, run any of:

```sql
select * from private.active_users;        -- daily / weekly / monthly active people, last 30 days
select * from private.retention;           -- day-1, day-7, day-30 retention by sign-up week
select * from private.onboarding_funnel;   -- how many people reach each onboarding step
select * from private.feature_usage;       -- which events and screens are used (last 30 days)
select * from private.top_errors;          -- most common errors (last 30 days)
```

Rows older than 400 days are removed by `public.telemetry_prune()` (scheduled automatically when
`pg_cron` is enabled; otherwise run `select cron.schedule('ascend-telemetry-prune', '17 3 * * *',
'select public.telemetry_prune()');` once pg_cron is on).

## Over-the-air updates (EAS Update)

JavaScript-only fixes can reach phones without a new store upload. Builds made after this change
(version 20 and up) check for an update when the app starts and use it from the next launch.

```bash
npx eas-cli@latest update --channel production --message "Fix: …"
```

Each build only accepts updates made for the same native code (`runtimeVersion: fingerprint`), so an
update can never break an older build. Anything that adds a native module still needs a store build.

## Tests (no Supabase needed)

`npm test` runs every migration on an in-process Postgres (PGlite) with Supabase-style roles and checks
the security rules as several different users, plus the encryption and backup crypto.

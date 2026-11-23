# Community system — build & test report (2026-11-23)

> **Where this lives now:** `Downloads/ascend-master/ascend` (clone of github.com/lianazenin-sudo/ascend),
> branch `community-auth`, on top of the latest `master` (new UI). Nothing is committed or pushed yet.
> The older folder `Downloads/ascend-master/ascend-master` was a stale download of commit `ad14bb7`.

## Login & sessions (one account across the whole app)

**What was wrong**
* Every screen checked the session on its own and briefly saw "no session" while it was being restored,
  so Community/Messages showed a "Log in" card to people who were already signed in.
* Google sign-in was never implemented (the button showed "arrives with the first store build"), and the
  Google provider is **disabled** in Supabase (`Unsupported provider: provider is not enabled`).
* Allowed redirect URLs were `localhost:8121` and `ascend://` — the web app runs on **8081**.
* Background profile sync used an upsert that the database (correctly) refuses → 403 on every sync.

**What changed**
* `src/lib/session.tsx`: one `AuthProvider` (mounted once) restores the saved session, follows every auth
  event (refresh, other tabs, sign-out) and exposes `useAuth()` → user, id, email, profile, status
  (`loading`/`signedIn`/`signedOut`), sign-out. The splash screen stays up until the session is restored.
* One Supabase client (`src/lib/supabase.ts`), PKCE flow, tokens auto-refreshed (foreground-only on phones).
* `SignedIn` gate: spinner while restoring, never a login flash; when signed out → normal log-in screen
  with `?next=` and you come back to the same page afterwards. No separate Community login exists.
* Continue with Google (web redirect / native auth sheet) → `/auth-callback` exchanges the one-time code
  once, restores progress, continues to `next`. The button only appears when Google is enabled.
* Profiles: migration `20261127000000_auth_profiles.sql` (applied) — names from Google `full_name`,
  repairs accounts missing a profile row, `ensure_profile()` at sign-in; one row per account (primary key).
* Sync now updates your profile row instead of upserting (403 fixed).

**Tested (live project, your signed-in session, read-only)**: every section (Social, Messages, Rankings,
Friends, Servers, Feed, Habits, Journey, Profile, Notifications, Privacy, Security) opens signed in with no
login prompt; refresh on Community — no prompt at any 100 ms sample; fresh tab (reopen) on Messages —
signed in; two tabs at once — both signed in; all Supabase requests 2xx after the sync fix.
Automated: 80 tests (incl. RLS separation between users, profile repair, no id changes).
**Not tested live:** Google (disabled), intentional sign-out (would sign you out), two live accounts
(would need new accounts/passwords).

**To switch on Google (you):**
1. Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID → *Web application*.
   Authorised redirect URI: `https://pjboihymcwdunfifnwcb.supabase.co/auth/v1/callback`.
   (OAuth consent screen: app name ASCEND, your support email, scopes email/profile/openid.)
2. Supabase → Authentication → Sign In / Providers → Google → enable, paste Client ID and Client secret, save.
3. When you have a production web address, add it to Authentication → URL Configuration (Site URL and
   `https://your-domain/**`). Already allowed: `http://localhost:8081/**`, `http://localhost:8121/**`,
   `ascend://**`, `exp://**`. Site URL is still the default `http://localhost:3000`.


Stack (unchanged): Expo SDK 58 / React Native 0.88 / Expo Router + Supabase (Postgres, Auth,
Realtime, Storage). All community data is real server data — no demo users, fake presence or
simulated messages. Security design and threat model: [SECURITY.md](SECURITY.md).

## Status of the live project (ASCEND, done 2026-11-23)

* `.env` points the app at the project (publishable key only; `.env` is git-ignored).
* Migrations `20261124…community_live`, `20261125…community_extras` and `20261126…realtime_private` are applied (verified: 15 new tables, buckets `avatars`/`dm-media`/`post-media`, storage and realtime access policies).
* Realtime **“Allow public access to channels” is off**; every app channel is private and authorized per user.
* Minimum password length raised to 8 (matches the app).
* **Still for you to decide/do:** make your account admin (`update public.profiles set role = 'admin' where id = '<your user id>';`), enable `pg_cron` and schedule ranking alerts, turn on “Confirm email” after adding your own SMTP provider, enable CAPTCHA, and the push setup below.

## How to run it

1. Create a Supabase project; put the URL and publishable key in `.env` (see `.env.example`).
2. Apply every file in `supabase/migrations/` in order (`supabase db push`, or paste into the SQL editor).
3. Follow the dashboard checklist in SECURITY.md §5 — **especially turning off Realtime "Allow public access"**.
4. `npm install`, then `npx expo start`. `expo-secure-store` and `expo-crypto` are new native
   modules: they're in Expo Go, but an existing **development build must be rebuilt**.
5. Tests: `npm test` (no Supabase needed), `npm run typecheck`, `npm run lint`.

## What was built

| Area | What works |
|---|---|
| **Community home** (tab renamed "Community") | Notification bell + message badges (live), welcome path for newcomers, league card, friends online, live activity + composer, trending discussions, challenges, recent achievements, weekly podium, recommended servers (from interests, computed on the device), active guilds. |
| **Direct & group messages** | E2EE text, photos/files, replies, reactions, edit, delete-for-everyone, sent / delivered / read ticks, typing indicators, unread counts, message requests for non-friends, pins, local search, older-history paging, live updates. Groups: names, descriptions, owner/admin/member roles, add/remove members, transfer ownership, mute, leave, member list with online status, safety numbers. |
| **Servers & channels** | 14 interest servers (added the missing *Appearance & Grooming*), channel drawer (replaces the cramped 150 px sidebar), live chat with replies, reactions, edits, deletes, @mentions (notify + highlight), online members via presence, member list, join/leave, report. Guild chats and challenge discussion rooms reuse it. |
| **Guilds** (user-created groups) | Existing create/join/invite plus **join requests** for invite-only guilds, with officer approval and notifications. |
| **Feed** | Post types (update, progress, question, workout, learning, habit milestone), photo, audience (everyone / friends / only me), reactions, threaded replies, share, delete, report. Filters: For you, Following, Friends, Guild, Discover (ranks discussion and progress over likes, decays with age). |
| **Friends** | Search, requests, accept, remove/cancel, follow, partners, block/unblock + blocked list, encrypted "cheer" and challenge messages, badges on profiles. |
| **Challenges** | Required active days, live progress from verified XP, participants & leaderboard, discussion room, invite friends, completion badge claim. Added 100-Day Consistency and Daily Workout challenges. |
| **Rankings** | Global / country / friends / league / guild × week / month / season / all-time, from server-verified XP only (daily cap, private sources excluded). Nothing is purchasable. |
| **Notifications** | Server-side in-app notifications with live delivery, per-kind preferences, dedupe and a daily cap. Message content never appears in notifications. |
| **Privacy controls** | Show online status, read receipts (reciprocal), typing indicators, who can message me, private profile, share stats, interests. |
| **Safety & moderation** | Community rules, report sheet (voluntary text for encrypted chats), auto-hide after 3 reports, moderator console (queue, remove/dismiss, mute/suspend, appeals), user restriction view + appeals, rate limits, duplicate and new-account link blocking. |
| **Security** | See SECURITY.md. In-app "Encryption & privacy" screen explains exactly what is and isn't encrypted, its limitations, and manages this device's keys (rotate, erase old keys, sign out of encrypted chat). |
| **Fair access** | Nothing in the community is behind Premium. |

## What was tested, and how

`npm test` — **57 tests, all passing**:

* **Crypto unit tests (12)** — round trips for every member device, padding, non-recipients can't
  decrypt, tampering with ciphertext / recipient list / conversation is rejected, a forged sender
  key is rejected, fresh keys per message, archived keys open history, file encryption, safety numbers.
* **Database tests (42)** — every migration applied to real Postgres (PGlite) with Supabase-style
  roles, `auth.uid()`, storage and realtime stubs. Run as several different users:
  registration trigger, profile privacy, role escalation blocked, online-status switch, friend
  requests / notifications / prefs, blocking, device keys, plaintext DMs rejected, outsiders see
  nothing, receipts, edit/delete, inbox unread counts, message requests & DM policy, group roles,
  no history for new members, removed members lose access, pins, realtime topic authorization,
  storage policies, feed visibility and filters, comments/replies, rate limits, link limits,
  servers/reactions/mentions/edits, XP-gated rooms, reporting, auto-hide, moderator-only queue,
  restrictions and appeals, challenge progress/badges/invites, ranking updates, daily cap, forged
  XP rejected, private profiles hidden, a 200-user / 2,000-post timing check.
* **End-to-end flow (3)** — real encryption on top of the real database rules: two users exchange
  messages and only ciphertext exists in the table; group add/remove; new device included, revoked
  device excluded.
* `npm run typecheck` and `npm run lint` — clean. Web bundle builds (`expo export`).
* All new screens open at 375 px width without crashes or horizontal overflow (checked in a browser;
  with no backend connected they show the sign-in/offline gate).

## Added in the second pass

| Feature | What works |
|---|---|
| **Push notifications** (app closed) | Expo push tokens per phone (moved to whoever signs in last), server-side queue filled by triggers, `push` Edge Function sends through Expo and drops dead tokens, retries up to 5×. Chat pushes say only “New message” and collapse per chat; muted chats and “New message alerts: off” send nothing. Tapping a push opens the right screen. Settings → Notifications has the switches. |
| **Profile pictures** | Upload/remove in Profile & privacy; shown everywhere avatars appear (feed, chats, lists, rankings). Private bucket; hidden for private profiles and blocked people. Moderators can remove them. Off for under-18s. |
| **Group pictures** | Admins set them in Chat info; visible to members only (labelled as not end-to-end encrypted). |
| **Video posts** | One video (≤ 60 s, ≤ 50 MB) per post, uploaded from the file (not base64), played with `expo-video`. Off for under-18s. |
| **User-created servers** | Anyone can create up to 5 (free). Public or private, icon, colour, custom channels. Search directory, join or request to join, owner/admin/moderator/member roles, accept/decline requests, remove/ban, transfer ownership, delete, report. Server moderators can delete messages. ASCEND moderators can remove servers. |
| **Ranking alerts** | “You moved up” (into the top 10, up 10+ places, or past a friend) and “a friend passed you” (once a day per pair), checked when the app opens and hourly via pg_cron when available. Both can be switched off. |
| **Encrypted progress backup** | Opt-in passphrase + recovery key; unlock on a new phone; change passphrase; show recovery key again; turn off. Sync never overwrites an encrypted backup from a locked phone, and never uploads an empty phone over a backup. |
| **Plaintext purge** | `admin_purge_plaintext_dms()` (admins only) erases pre-encryption messages. It has **not** been run — run it when you decide to. |

Tests now: **77 passing** (`npm test`) — adds 16 database tests for the features above and 4 backup-crypto tests. Typecheck, lint and the web build are clean; every new screen opens at 375 px without crashes. A web crash from the notification-tap hook was found in the browser check and fixed.

## Community challenges (third pass, applied live 2026-11-23)

Migration `20261128000000_challenges.sql`, screens `app/events.tsx` (Discover / My challenges), `app/event/new.tsx` (create, 10 templates), `app/event/[id].tsx` (challenge page), `app/event/manage/[id].tsx` (creator dashboard).

- **Creating unlocks at 2,500 XP** (server-checked XP from real missions; joining is always free; moderators and official challenges exempt; migration `20261201000000_challenge_xp_gate.sql`, applied live). Then: 7/14/21/30/60/90 days or custom, daily or N times a week, rest days, check-in / habit / workout / timed / photo-video proof / reflection, participant limit, public / friends / invite-only, solo or teams, rules, milestones. Limits: 5 new challenges a day, 30 active, duplicate titles blocked, public text goes through the content filter.
- **Scoring is server-side.** One completion per person per day (or week); the local date must be within a day of server time. Habit/workout completions are marked *verified* only if the app's activity log has a matching entry; proof stays *pending* until the creator (or a moderator) approves it, and creators can't review themselves. Proof files are visible only to the owner, the creator and moderators.
- **Shared streaks**: rule is everyone, a percentage, or a total number of completions. Rest days and the still-open current day never break a streak. Shown as "Day 18 of 30 · 4 of 5 done today".
- **Leaderboards**: overall, today, friends, teams. Teams rank by consistency (completions ÷ members ÷ days), so size doesn't win.
- **Rewards**: milestone badges, completion badge, capped XP (≤ 300 per challenge, ≤ 10 per required day, ≤ 300 a week, only with 3+ participants). Check-ins pay no XP. Nothing is erased if you miss days or leave.
- **Announcements** for milestones, completion, first place and group streaks — public challenges only, at most 6 a day per person, off if "Share challenge achievements" (Public profile) is off or the profile is private. Notes and proof are never posted.
- **Notifications**: invites, milestones, group streaks, "one more needed today", overtaken, someone finished, someone joined, proof to review, cancelled — each switchable in notification settings. Local reminders: starting tomorrow, ending soon, and one gentle evening reminder (respects quiet hours).
- **Moderation**: report challenge, moderators can remove a challenge from the queue; creators can remove participants, edit text/visibility/limit, and cancel (dates and scoring lock once started).
- **Tests**: `tests/db/challenges.test.mjs`, 19 tests incl. 50 concurrent users; full suite 99/99. Checked live: tables, 25 functions, proof storage policy, realtime, and that internal reward functions aren't callable by clients.
- **Not verified on a device**: proof photo/video upload and review end to end, and team challenges with real people — create one with 2–3 test accounts before launch.

## Launch readiness (fourth pass, 2026-11-23)

Migration `20261129000000_launch_hardening.sql`, scripts `supabase/tests/live_check.sql` and `supabase/tests/security_audit.sql`, tests `tests/db/hardening.test.mjs`.

**Live results (production database, 2026-11-23):** migration applied; security audit 0 issues; live check 23/23 passed and fully rolled back (no test users, challenges or messages left). With 300 people in one challenge: leaderboard ~355 ms, shared streak ~27 ms, a check-in ~400 ms, feed ~2 ms, discover ~8 ms.

**Fixed**
- **League placement could be rewritten through the API** (`season_leagues` had no row level security). Now locked to server functions only.
- Signed-out visitors no longer hold any write grants on the app's tables (row level security already blocked them).
- The challenge edit screen offered a "Friends" option that actually behaved as invitation-only; it now offers the two real options.
- Server notification defaults now match the app (the "someone joined / moved ahead / finished" challenge alerts are opt-in on both).
- Leaderboards and shared streaks are about 4x faster (each person's days are loaded once; the group is counted per day in one query).

**Added**
- **Spam checks on all public text**: no links on day one, max 3 links, no chat-app invite links in the first week, common scam phrases blocked, max 8 mentions, no walls of repeated characters, and the same text posted 3+ times in 10 minutes anywhere is stopped. Private chats are encrypted and never scanned.
- **Automatic 24-hour mute** when 5 different established accounts (older than 3 days) report someone's public posts within a day; the person is told and can appeal; a moderator reviews. New accounts can't brigade, and profile-only reports don't count.
- **Quiet hours for pushes on the server**: the app sends your quiet hours and time zone; no push is sent during them (moderation notices excepted) and the notification waits in the app.
- **Live check script**: runs real multi-user flows on the production database (rooms, mentions, feed visibility, impersonation and private-column checks, spam rules, reports → hide → mute, challenge join/check-in/no double or backdated check-ins/leaderboard/shared streak/nudge, quiet-hour pushes, realtime topic authorisation) plus a 300-person load test, then rolls everything back. Run it from the SQL editor; the error message it ends with is the report.
- **Security audit query**: lists tables without row level security, anonymous write grants, definer functions without a fixed search path, internal functions callable by users, public buckets and anonymous read policies. Empty = pass.

**Only you can do these (they need your accounts, devices or decisions)**
1. **Test on real phones** with 2–3 accounts: sign-in (email + Google), DMs and groups, push on a locked phone, photo/video posts and challenge proof, keyboard and chat layout on iOS and Android. A development build is needed for push (`npx eas-cli@latest build --profile development`).
2. **Turn on CAPTCHA** in Supabase → Authentication → Bot and abuse protection, and add the matching site key to the sign-up screen (needs an hCaptcha or Cloudflare Turnstile account — tell me which and I'll wire it in).
3. **Fill in the developer name and contact email** in `store/privacy-policy.html` and publish it at a public URL for the store listings.
4. **Independent security review** of the encryption (SECURITY.md lists what to review). Self-checks and the audit above are not a substitute for an outside reviewer.
5. **Push credentials**: Apple push key and Firebase (FCM) credentials in EAS, and the push Edge Function secret (see "Push setup").

## Push setup (once)

1. **Credentials:** `npx eas-cli@latest credentials` — add an APNs key (iOS) and FCM v1 service account (Android). Push needs a development or store build, not Expo Go on Android.
2. **Deploy:** `supabase functions deploy push --no-verify-jwt`, then `supabase secrets set PUSH_SECRET=<long random string>` (optionally `EXPO_ACCESS_TOKEN`).
3. **Connect the database:** enable the `pg_net` extension, then in the SQL editor:
   `insert into private.app_config values ('push_url', 'https://<project>.supabase.co/functions/v1/push'), ('push_secret', '<same secret>');`
4. Optional safety net: enable `pg_cron` and schedule a call to the function every minute. Ranking alerts schedule themselves when `pg_cron` is on at migration time; otherwise run `select cron.schedule('ascend-rank-alerts', '7 * * * *', 'select public.rank_check_all()');`.

## Files

* `supabase/migrations/20261124000000_community_live.sql` and `20261125000000_community_extras.sql` — backend; `supabase/functions/push/` — push sender.
* `src/lib/e2ee-core.ts` (crypto), `src/lib/e2ee.ts` (keys on device), `src/lib/chat.ts` (messaging), `src/lib/social.ts` (feed, notifications, presence, moderation, challenges).
* Screens: `(tabs)/community`, `messages`, `dm/[id]`, `chat-info/[id]`, `server/[id]`, `feed`, `activity/[id]`, `event/[id]`, `notifications`, `public-profile`, `security`, `safety`, `moderation`; components `chat-ui`, `feed`.
* Tests: `tests/e2ee.test.ts`, `tests/db/*.mjs`.
* Updated `app.json` photo-permission text and `store/privacy-policy.html` (private messages, presence, posts, photos) — **have these reviewed** before publishing.

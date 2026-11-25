# ASCEND — Google Play release pack

Status as of 24 Nov 2026. Nothing has been uploaded to Play Console yet. This pack holds every answer and file the Console asks for.

## 1. The build

| | |
|---|---|
| Package (application ID) | `com.r6studio.ascend` |
| App name on device | ASCEND |
| Version name / code | 1.0.0 / 13 (EAS increments the code on every production build) |
| Format | Android App Bundle (`.aab`), EAS profile `production` |
| Target / min / compile SDK | 36 / 24 / 37. Play requires target 36 for new apps since 31 Aug 2026, so this passes |
| Signing | EAS-managed upload key (stored on Expo's servers, never in the repo). Enrol in **Play App Signing**, which is the default for new apps. Google then holds the app signing key and the EAS key is only the upload key |
| Backend | Supabase production `pjboihymcwdunfifnwcb`. The app only contains the **publishable** key. No service-role key or secrets are in the app |
| EAS build | https://expo.dev/accounts/lianazenins-team/projects/ascend/builds/5a30cf00-05f4-4af2-9f2f-e5d10b2ec1bf (versionCode 13, 25 Nov 2026). AAB: https://expo.dev/artifacts/eas/DfPMYc4A9XDjxQw86goWBYt5ZwW6eKdsSNZwRY0Gqyg.aab |

### Android permissions in the release manifest
`INTERNET`, `VIBRATE`, `MODIFY_AUDIO_SETTINGS`, `POST_NOTIFICATIONS` (asked only when the person turns reminders on), `RECEIVE_BOOT_COMPLETED` (re-schedules reminders after a restart), and `CAMERA` (only when taking a progress or proof photo).
Removed on purpose: `RECORD_AUDIO`, `SYSTEM_ALERT_WINDOW`, storage permissions, and **all foreground-service permissions**. Because of that, Play Console does **not** need a foreground-service declaration or video.

## 2. Store listing
Copy-paste text: [`play-upload/store-listing.txt`](play-upload/store-listing.txt).
Graphics (all checked against Play's limits):

| File | Size | Play requirement |
|---|---|---|
| `play-upload/app-icon-512.png` | 512×512, 32-bit PNG | 512×512, 32-bit PNG, ≤1 MB ✓ |
| `play-upload/feature-graphic-1024x500.png` | 1024×500, 24-bit PNG | 1024×500 JPEG or 24-bit PNG ✓ |
| `play-upload/screenshots/` (8 files) | 1080×1920 PNG | 2–8 phone screenshots, 9:16, 320–3840 px. ≥4 at ≥1080 px for promotion ✓ |

No tablet screenshots: the app is portrait-only and phone-first, so leave the tablet sections empty.

## 3. App content declarations (Policy → App content)

**Privacy policy:** https://ascend-website-wheat.vercel.app/app-privacy

**Ads:** No, the app contains no ads.

**App access:** "All or some functionality is restricted". An account is needed to use the app. Give reviewers:
- Instructions: *"Tap Get started → create an account with any email, or log in with the test account below. Community, rankings, challenges and chat need an account. Premium is shown as 'coming soon' and cannot be bought."*
- Username/password of a **dedicated reviewer account** that you create (see section 6). Don't use your personal account.

**Content rating (IARC questionnaire):** Category: *Social / Communication*-style app with user interaction.
- Violence, sexual content, profanity, drugs, gambling: **No**
- Users can interact or exchange content: **Yes** (chat, posts, comments, photos)
- Shares user's physical location: **No**
- Allows digital purchases: **No** (Premium is not on sale in this version)
- Unrestricted internet access/web browsing: **No**
Expected result: roughly *Teen / PEGI 12* because of user interaction.

**Target audience and content:** Age groups **13–15, 16–17, 18+**. The app is not designed for children under 13, and it doesn't appeal to children (no cartoons or child themes in the listing). The in-app protections for 13–17 are no diet targets and photo features switched off. If you'd rather avoid teen-safety reviews, choose **18+ only** and update the privacy policy to match.

**News app:** No. **COVID-19 app:** No. **Government app:** No. **Financial features:** None.

**Health apps declaration:** Select *Fitness / habit tracking (wellness)*. It is not a medical device and offers no diagnosis or treatment.

**Data safety:** see section 4.

**Account deletion:**
- In-app path: Settings → Account → Delete my account. This deletes the account, backup, XP history and messages on the server, then clears the phone. As of this build it stops and shows an error if the server delete fails.
- Web link (required): Play wants a page that names the app and gives the steps. The privacy policy's "Keeping and deleting your data" section does this, so `https://ascend-website-wheat.vercel.app/app-privacy` works today. A dedicated page is clearer for reviewers. Draft: [`delete-account.html`](delete-account.html), ready to add to the website as `/delete-account`.

## 4. Data safety form

General: data is encrypted in transit ✓. Users can request deletion ✓. Data is **not sold**. Data is **not shared** with third parties (Supabase and Expo act as service providers, which Play does not count as "sharing").

| Data type | Collected | Required or optional | Purpose |
|---|---|---|---|
| Personal info → Name | Yes | Required | Account management, app functionality |
| Personal info → Email address | Yes | Required | Account management |
| Personal info → User IDs | Yes | Required | Account management, app functionality |
| Health and fitness → Fitness info (habits, workouts, check-ins backup) | Yes | Required for backup | App functionality |
| Messages → Other in-app messages (server/guild chat, posts, comments; private chats are E2E encrypted) | Yes | Optional | App functionality |
| Photos and videos → Photos, Videos (profile picture, post media, challenge proof, encrypted chat media) | Yes | Optional | App functionality |
| App activity → App interactions (XP history, streaks for rankings) | Yes | Required | App functionality |
| App activity → Other user-generated content (goals, journal backup) | Yes | Optional | App functionality |
| Device or other IDs → push token | Yes | Optional | App functionality (notifications) |
| Location, contacts, financial, calendar, audio, web history | **No** | — | — |
| Crash logs / diagnostics | **No** (no crash SDK in this build) | — | — |

## 5. Monetisation
Premium ($9.99/month, $79.99/year) is **not** ready for sale. Store builds show "Premium is coming soon" with a disabled button, and no fake purchase is possible (`src/lib/flags.ts`). Launch free. For a later update, add Google Play Billing with RevenueCat or `react-native-iap`, create subscription `ascend_premium` with base plans `monthly` and `annual`, and verify purchases on the server before granting access.

## 6. What only you can do (in order)
1. **Deploy the missing database migration.** `supabase/migrations/20261130000000_post_edits.sql` is not live, so editing a post or comment currently shows "This isn't available yet". Run `npx supabase login`, then `npx supabase link --project-ref pjboihymcwdunfifnwcb`, then `npx supabase db push --include-all`.
2. **Supabase → Authentication → URL Configuration:** make sure `ascend://**` is in Redirect URLs. Email confirmation, password reset and Google all return to the app through it.
3. **Google sign-in (optional, currently off):** Google Cloud Console → create an OAuth client of type *Web application* with redirect URI `https://pjboihymcwdunfifnwcb.supabase.co/auth/v1/callback`, then Supabase → Auth → Providers → Google → paste the client ID and secret → enable. The button appears in the app automatically. No SHA-1/SHA-256 fingerprints are needed, because sign-in runs through the browser and not the native Google SDK.
4. **Remote push on Android (optional, later update):** create a Firebase project, add the Android app `com.r6studio.ascend`, download `google-services.json` into the project root, add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`, upload the FCM V1 service-account key with `npx eas-cli credentials` → Android → Push Notifications, then rebuild. Until then the app explains that lock-screen community alerts are coming soon. Local habit, mission and streak reminders already work without it.
5. **Reviewer test account:** create one in the app (e.g. a new Gmail alias), finish onboarding, and enter it under App access.
6. **Play Console:** create the app (name ASCEND, App, Free), complete everything in section 3 and the listing, upload the `.aab` to **Internal testing**, and install it from the opt-in link on your phone.
7. **Testing requirement:** if your developer account is a **personal account created after 13 Nov 2023**, Google requires a **closed test with at least 12 testers opted in for 14 days in a row** before you can apply for production. Organisation accounts can go straight to production after internal testing.
8. **Apply for production** (Dashboard → "Apply for production") after the closed test, then roll out 1.0.0.

# ASCEND community — security & privacy design

This document describes what is protected, how, and what is **not** protected. Keep it in sync with
`src/lib/e2ee-core.ts` and `supabase/migrations/20261124000000_community_live.sql`.

> **Status:** the end-to-end encryption has unit and integration tests but has **not been
> independently audited**. The app says so in every chat ("not yet independently audited").
> Do not market it as audited until an external review is complete.

## 1. What is protected, and how

| Data | Protection | Who can read it |
|---|---|---|
| Direct & group chat messages, photos, files | **End-to-end encrypted** on the sender's device (see §2). Server stores ciphertext only. Clients cannot insert plaintext (RLS: `body is null and enc is not null`). | Devices of chat members at the time of sending. Not ASCEND, not moderators, not admins. |
| Servers / channels / guild & challenge rooms | TLS in transit, Postgres RLS (room access rules), disk encryption at rest (Supabase). **Not E2EE.** | Members allowed in the room; ASCEND staff with database access; moderators when reported. |
| Feed posts, comments, post photos | TLS, RLS by audience (public / friends / only me), private storage bucket with signed URLs. **Not E2EE.** | The chosen audience; moderators when reported. |
| Profile card | RLS + column privileges. | Signed-in players (unless profile is private). |
| Online status, read positions, notification prefs | Column privileges hide them; exposed only via functions that apply each person's switches. | Friends (online), chat members (receipts, if both enabled). |
| Progress backup — encryption on | **End-to-end encrypted** (§2b). Server stores ciphertext + a passphrase-wrapped key. | Only the owner (with passphrase or recovery key). |
| Push notifications | Chat pushes say only “New message” (no sender, group name or text). Community pushes contain a short line such as “Ana commented on your post.” | Apple/Google see push text; the device owner. |
| Profile pictures | Private `avatars` bucket; readable only where the profile is visible (not private, not blocked). | Signed-in players who can see the profile; moderators can remove them. |
| Group pictures | Members-only chat bucket. **Not E2EE** (shown in-app). | Group members. |
| User-created servers | RLS: public servers readable by all signed-in players; private ones by members only; posting needs membership; bans enforced. **Not E2EE.** | Members; server owner/admins/mods; ASCEND moderators. |
| Passwords | Supabase Auth (bcrypt hashes). The app never stores passwords. | Nobody. |
| Progress backup — encryption off (default) | RLS (owner only), TLS, disk encryption. Not E2EE. | Owner; ASCEND staff with database access. |

## 2. Chat encryption design (`ascend-e2ee/v1`)

Built only from audited primitives in the `@noble/curves`, `@noble/ciphers` and `@noble/hashes`
libraries (Cure53 / independent audits): **X25519, HKDF-SHA-256, XChaCha20-Poly1305, Ed25519**.
No custom ciphers.

* **Device identity.** Each install creates an X25519 key (receive) and an Ed25519 key (sign).
  Private keys are stored in the OS keychain/keystore via `expo-secure-store`
  (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`, excluded from backups). On the web there is no keychain:
  keys live in `localStorage` (weaker; disclosed in-app). Public keys go to `device_keys`.
* **Sending.** Random 32-byte message key `K`; payload (JSON, padded to 128-byte blocks)
  encrypted with XChaCha20-Poly1305 under `K`, AAD = conversation‖sender‖device. One ephemeral X25519
  key per message; for every active device of every current member (including the sender's own),
  `HKDF(X25519(eph, device), salt = ephPub‖devicePub, info = conversation‖deviceId)` wraps `K`.
  The sender device signs a digest of the whole envelope (incl. the recipient list) with Ed25519.
* **Receiving.** Recipient fetches the sender device's public signing key, checks it belongs to the
  message's `sender_id`, verifies the signature, unwraps `K`, decrypts.
* **Groups.** Fan-out per message to current members' devices ("sender-side fan-out", like Signal's
  pre-sender-key groups). Removing a member immediately stops new keys for them, and RLS stops them
  reading rows. New members get `joined_at = now()`: RLS hides earlier rows and they were never
  given keys for them. Cost is O(members × devices) per message (limit: 50 members, 5 devices each).
* **Files.** Encrypted with a fresh XChaCha20-Poly1305 key on the device, uploaded as opaque bytes to
  the private `dm-media` bucket (members-only storage policy); key + nonce travel inside the
  encrypted message.
* **Key management.** Max 5 active devices per account (oldest is revoked). "Rotate my keys" creates
  a new device identity, revokes the old one, and archives the old private key (max 12) so history
  still opens; "Erase older keys" deletes the archive (better forward secrecy, history lost on this
  device). "Sign this device out of encrypted chat" deletes keys and revokes the device. Account
  deletion revokes the device then deletes everything server-side.
* **Verification.** Safety numbers (60 digits, both sides identical) over both people's device key
  sets; key-set changes since you last saw them trigger an in-chat notice (trust on first use).

### Limitations (also shown in the app)

1. **Not the Signal Protocol or MLS.** There is no double ratchet: a stolen device X25519 private key
   can decrypt past messages addressed to that device (no per-message forward secrecy, no
   post-compromise security). Rotation limits the window.
2. **Key directory trust.** Public keys come from our server. A malicious server could add a device
   to someone's key set. Mitigations: safety numbers and key-change notices. No key transparency log.
3. **Metadata is visible to the server:** membership, timestamps, approximate size (padded), reply
   links, reactions (emoji), read/delivered markers.
4. Edits re-encrypt and replace the envelope; deletes erase it server-side, but recipients may have
   seen or copied it.
5. Messages sent before this release are plaintext in the database and labelled "not encrypted".
   To purge them once users have migrated:
   `update public.direct_messages set body = null, deleted_at = coalesce(deleted_at, now()) where enc is null and kind <> 'system';`
6. Web key storage is weaker than mobile.

### Recommended upgrade path
* Commission an independent cryptographic and application security review.
* Move 1:1 chats to the Signal Protocol (libsignal via a native module in a development build) and
  groups to MLS (OpenMLS via a native module) — both need native code that Expo Go can't load.
* Add a key transparency / verification log.

## 2b. Encrypted progress backup (`src/lib/backup-core.ts`)

Opt-in (Settings → Encrypted backup). A random 32-byte key encrypts the snapshot with
XChaCha20-Poly1305 (AAD binds the user id). The key is wrapped with a key derived from the
person's passphrase using **scrypt (N=2¹⁵, r=8, p=1)** and only the wrapped form is stored
(`backup_keys`). A 52-character **recovery key** is shown once. A device that hasn't been unlocked
never uploads over an encrypted backup. Losing both passphrase and recovery key means the backup is
unrecoverable — by design. It's opt-in because turning it on silently would risk people losing their
progress. Limits: scrypt in JavaScript is slower than native, and the parameters are modest.

## 3. What administrators and moderators can and cannot access

**Cannot:** read direct or group chat contents or files, obtain anyone's private keys, see read
positions directly, or see a reporter's identity outside the moderation queue.

**Can (moderators):** view the report queue (`mod_queue`), public content that was reported, the
text a reporter *voluntarily* included from an encrypted chat, remove public content, mute/suspend
accounts for a time, decide appeals (not their own). **Admins** additionally assign roles
(`admin_set_role`). The first admin must be set in SQL:
`update public.profiles set role = 'admin' where id = '<user uuid>';`

Anyone with direct database access (Supabase project owners) can read non-E2EE data. Protect the
Supabase dashboard with SSO/2FA and never ship the service-role key in the app.

## 4. Abuse prevention

* Rate limits (server-side, per user): room messages 8 / 30 s; DMs 40 / min; comments 10 / min; posts
  20 / day; friend requests 30 / day; guild invites 30 / day; new chats 30 / day; reports 30 / day;
  new devices 10 / day.
* Duplicate room messages within 2 minutes are rejected. Links are blocked for accounts < 24 h old.
* Three independent reports hide public content until reviewed.
* Restrictions: **mute** (no public posting) and **suspend** (no DMs, friend requests, invites,
  challenges). Appeals via Settings → Safety.
* Blocking removes friendships/follows and hides both people from each other everywhere.

## 5. Operational checklist (Supabase dashboard)

- [ ] Apply all migrations in `supabase/migrations/` in order.
- [ ] **Realtime → Settings: turn off "Allow public access"** so only private channels (authorized
      by `realtime_topic_allowed`) can be used for typing and presence.
- [ ] Auth: enable email confirmation, leaked-password protection, minimum length ≥ 8, and CAPTCHA
      (hCaptcha/Turnstile) for sign-up and sign-in to slow bots and credential stuffing.
- [ ] Auth rate limits: keep the defaults or lower them.
- [ ] Storage: confirm `dm-media` and `post-media` buckets are **private**.
- [ ] Set at least one admin (see §3) and a few moderators.
- [ ] Enable Point-in-Time Recovery / backups; restrict dashboard access (2FA).
- [ ] Only the publishable (anon) key goes in `.env`. Never ship the service-role key.
- [ ] Push: see COMMUNITY_REPORT.md → “Push setup”. Keep `PUSH_SECRET` private; the Edge Function rejects calls without it.

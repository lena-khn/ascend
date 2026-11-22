# My Transformation — UX plan

The feeling to design for: *"I made a promise to myself. I know who I want to become. I can see what I do every day. I have proof. I'm getting closer."*

Guiding rules: few new surfaces, everything reuses the existing glass cards, XP, streaks and achievements, and every photo is private by default.

---

## 1. Where things live (no dashboard sprawl)

| Surface | What changes |
|---|---|
| **Home** | One new card at the top that changes with the time of day: **Morning check-in** (before noon) → **Today's mission** → **Evening check-in** (after 18:00). Shows "Day 23 of your promise". Done = card collapses to one line. |
| **Habit check-in** | After tapping ✓, an optional **"Add proof"** row appears (photo, note, number, timer). Never required. |
| **My Transformation** (new screen, opened from the Home promise line and from Profile) | One scrolling page with four sections: **Promise** · **Timeline** · **Compare** · **Letters**. Weekly reviews and "Discover your potential" are entries inside it, not separate dashboards. |
| **Sunday** | The weekly review appears as a Home card and is saved into the Timeline. |

Tab bar stays at 5 tabs.

## 2. Features

### 2.1 The Promise to My Future Self
- New onboarding step after the plan is built (and reachable later from My Transformation).
- 6 short pages, one question each: current situation → future vision → reasons → commitments (picked from their habits + free text) → start date & duration (30 / 90 / 180 / 365 days) → message to future self.
- Final page: the agreement rendered as a "document" card, with the commitment statement, typed name, and a **finger-drawn signature** (react-native-svg + gesture handler; no new dependency).
- A clear line: *"This is a voluntary personal promise to yourself, not a legal agreement."*
- Saved as a read-only document; "Reread my promise" anytime. **Renewal** is offered when the duration ends, and yearly after that; old promises are kept as history.
- RPG: signing unlocks the first journey milestone + "The Promise" achievement (one-time XP).

### 2.2 Show Your Work (daily proof)
- Proof types: photo, short video, written reflection, number (pages, reps, minutes, kg), workout log link, timed session link.
- Attached to a habit check-in, or standalone ("Other accomplishment").
- Each proof has visibility: **Private** (default) / Friends / Group. Spiritual, face and body photos are forced private unless the user changes it per entry.
- **No XP per photo.** Proof only adds a small "verified day" mark on the habit heatmap and counts toward weekly-review stats.

### 2.3 My Transformation
- **Timeline**: dated entries (proof, photos, measurements, milestones, weekly reviews, letters), filterable: Body · Mind · Skills · All.
- **Physical**: guided photo sets (front / side / back / face) with a ghost overlay of the last photo for consistent framing; optional measurements and weight; strength PRs pulled from existing workout logs.
- **Personal development**: books (from Reading), study hours (from focus logs), courses, skills, projects, other accomplishments — mostly auto-collected from existing data, plus manual entries.
- **Compare**: pick any two dates → side-by-side or slider before/after.
- **Monthly report**: auto-generated on the 1st (photos of the month, numbers, best streaks).
- **Private journal** entries live in the same timeline, marked with a lock.

### 2.4 Daily check-in
- **Morning (≈20 s)**: mood (5 faces) · main mission (pick from today's habits or type) · "Did you keep yesterday's promises?" (auto-answered from data, user just confirms) · optional gratitude line.
- **Evening (≈30 s)**: what did you accomplish (pre-filled from check-ins) · proof (shortcut to add) · one thing to improve · effort satisfaction 1–5.
- Coach uses the answers: low mood or low satisfaction → tomorrow suggests the short version of missions; "improve" text becomes tomorrow's focus line.
- Reuses and extends the existing `checkIns` / `dayReflections` data.

### 2.5 Weekly Transformation Review (Sundays)
- Habits and missions completed, current/best streaks, fitness, learning and productivity numbers, proof submitted, achievements, vs. last week, areas needing attention.
- Short reflection paragraph ("what you did, where you improved, what to focus on").
- User sets 1–2 priorities for next week; these appear on Home all week.
- RPG: submitting the review = personal milestone + XP once per week.

### 2.6 Letters to my future self
- Write on day 1 (prompted after the Promise), monthly, or anytime. Optional attached starting photos.
- Open date: 30 / 90 / 180 / 365 days or custom. Letters are sealed (content hidden) until then.
- On the open date: a full-screen "A letter from you" moment showing the letter next to progress since then (photos then vs now, streaks, habits kept, books, PRs).

### 2.7 Discover Your Potential (optional AI)
- Starts with questions, not judgement: what do you want to improve, experience, equipment, time available.
- Consent screen before any upload: what is sent, that it is analysed and **not stored** after the response, and that photos can't reveal health, genetics or future potential.
- Output: neutral description of visible fitness characteristics, realistic goals, training approach and plan; for face: grooming, skincare (non-diagnostic), hair and style ideas.
- Hard rules in the system prompt *and* the UI: no attractiveness scores or rankings, no potential predictions, no promises of a specific look, no diagnoses, no shaming.
- Results saved as a private timeline entry; deleting it deletes the analysis.
- Under-18 accounts: AI photo analysis and body/face photo sets are off (matches the existing Glow-up rule).

### 2.8 Community and accountability
- Share a *selected* milestone or weekly review to friends / partner / group (existing activity feed, reactions, comments).
- Accountability partner sees: streaks, weekly check-in done/not done — never photos unless shared per entry.
- No public photo galleries, no appearance leaderboards. Leaderboards stay XP-only and never read transformation data.

## 3. RPG integration (rewarding effort, not uploads)
| Event | Reward |
|---|---|
| Sign the Promise | Achievement "The Promise" + first journey milestone, one-time XP |
| First 7 days kept after signing | "Seven Days Kept" achievement |
| Weekly review submitted | Personal milestone + XP (once per week) |
| Reach promise duration (30/90/…) | Special badge per duration |
| Letter opened | "Message Received" achievement |
| Photos / proof | No XP. Timeline + "verified" marks only |

## 4. Privacy and security
- Photos and videos are copied into the app's private storage (not left in the picker cache). They are never synced by default.
- Private by default; per-entry visibility; delete entry → file, thumbnail and AI analysis are deleted together; "Delete all transformation data" in Settings.
- AI analysis only after explicit consent, per upload; images sent to our own server function, processed, then discarded; nothing used for ads or training.
- Transformation data is excluded from the public crest, leaderboards and the cloud snapshot unless the user opts in to backup.

## 5. Build order
1. **Promise** (onboarding + document + signature + renewal) and **daily check-in on Home**.
2. **Show Your Work** proof on check-ins + **My Transformation** timeline, photo sets, measurements, compare.
3. **Letters** + **weekly review** + monthly report.
4. **Discover Your Potential** + AI reflections (needs the backend decision below).
5. **Sharing** of selected milestones to friends / partner / groups.

## 6. Open decisions
- **AI backend** — there is none today; the coach is rule-based. AI needs a server function so no API key ships in the app.
- **Photo storage** — on-device only (most private), or optional private cloud backup.

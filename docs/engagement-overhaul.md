# ASCEND — Engagement overhaul (Dec 2026)

Status of this document: research summary, audit, plan, and what was built in this pass. The
"What still needs real people" section at the end is not optional — nothing here has been tested
with users yet.

---

## 1. Research summary — the principles, and exactly where they are applied

| Principle | What it means for ASCEND | Where it is applied |
|---|---|---|
| **Self-Determination Theory** (Deci & Ryan) — autonomy, competence, relatedness | Users pick their path; they *see* themselves getting better; other people are visibly there with them | Hero card shows *your* character, level and rank first (competence). Missions stay user-chosen; nothing is forced (autonomy). Community Home opens on people and shared challenges, not a blank composer (relatedness). |
| **Goal-gradient effect** (Hull; Kivetz et al. 2006) — effort rises as the goal gets closer | Always show the *nearest* finish line, not the furthest | "Next milestone" strip on Home picks the closest real target (next level, streak milestone, first mark, rank) and shows how close it is. XP-to-next-level is always visible. |
| **Endowed progress** (Nunes & Drèze 2006) — a started card gets finished more | The journey must feel already begun — *honestly* | The Starter Path counts things the user really did during onboarding (created a plan = mark 1 of the path is real). Nothing is pre-filled or faked; marks only count real data. |
| **Competence & mastery** | Visible improvement, personal records, harder missions over time | Skill paths, levels, ranks and adaptive missions already existed but were buried; Home now surfaces them. XP reward is visible on every quest before you do it. |
| **Immediate feedback** | The tap itself must answer: what happened, what it was worth, what it moved | Floating "+XP" rises from the exact button you tapped, the level bar on Home fills live, the haptic and sound fire together. |
| **Flow** (Csikszentmihalyi) | Difficulty tracks ability | Existing adaptive engine (`lib/adapt.ts`: comeback mode after missed days, short versions on low-mood days, level-ups of missions) is kept and now explained on the mission card (difficulty + minutes). |
| **Peak-end rule** (Kahneman) | People remember the best moment and the ending | The strongest effects are reserved for: first ever completion, finishing the day, level-ups and big streaks. The "day complete" moment now ends on a summary of what you did today, not a generic message. |
| **Cognitive load** (Sweller) | Less text, one obvious next action, progressive disclosure | Home reduced to 4 blocks: Hero → One next action → Today's quests → Also today. The year wheel (dense, decorative) moved behind a tap. Community reduced from 4 tabs + 2 hidden header pages to 5 plain tabs. |
| **Habit formation** (Fogg B=MAP; Lally et al. 2010; Wood) | Cue → small action → immediate reward; consistency over intensity | Existing reminders and daily cap kept. No new notifications were added. |
| **Social motivation** (Köhler effect, accountability) | Small groups, shared goals, friendly comparison | Challenges and groups are one tap from Community Home; activity feed shows achievements as visual cards. |

**Guard-rails we kept (dark patterns we refused):** no fake users, counts or progress; no loss-framed
"you'll lose your streak!" pressure; no variable-ratio loot; daily XP cap stays (300); sensitive
habits (break/quit/faith) are never auto-shared; reduced-motion and sound-off are respected
everywhere; sound has its own volume and mute.

---

## 2. Audit — why ASCEND felt flat (from code and the v20 screenshots)

The engine is good. The presentation buried it.

1. **No character on the first screen.** Home opened on a 260 px year wheel. Level, rank and XP were a
   single grey line under it. The "RPG" lived in `/character`, `/rank`, `/xp`, `/skills` — four taps away.
2. **No single next action.** Home had up to 6 sections (wheel, progress, next mission, habits, also
   today, habits to break) with similar weight.
3. **Rewards were invisible before and too far after.** Habits showed no XP value. On tap, the reward
   appeared as a toast at the top of the screen, far from the thumb.
4. **Too many surfaces.** ~120 routes. Journey (Habits/Goals/Plan), Progress, Profile, plus Bosses,
   Bonus missions, Planner, Glow-up, Training, Reading, Timers, Spiritual, Transformation…
5. **Community navigation was inconsistent.** 4 tabs (Groups · Challenges · Feed · Chats) plus 2 header
   icons that swapped the page (People, Rankings) with a "Back to groups" link — people got lost.
6. **The feed was text.** A level-up or achievement rendered the same as a status post.
7. **Sound was on/off only.** No volume.
8. **Analytics stopped at the door.** Only 12 events; nothing for first mission, community discovery,
   first message, challenge join — the exact funnel steps that need measuring.

The 40 testers' individual feedback is **not in the repository**. The summary in the brief was used
as the starting point; if raw notes exist, they should be coded against section 6's task list.

---

## 3. Prioritised plan

| # | Change | Why first | Status |
|---|---|---|---|
| P1 | **Home → Player HUD**: hero card (character crest, level, rank, live XP bar, streak), one "Next up" action, quests with visible XP, nearest-milestone strip | First 10 seconds decide everything | Built |
| P2 | **Reward feedback**: "+XP" rises from the tapped check, level bar fills live, first-ever-completion moment, day-complete summary | Core loop must feel good | Built |
| P3 | **Community → 5 tabs**: Home · Discover · Messages · Challenges · Rankings; visual achievement cards in the feed | Biggest confusion source | Built |
| P4 | **First five minutes**: starter path on Home for new players, contextual "tap the circle" hint on the first quest | Day-0 retention | Built |
| P5 | **Sound volume + mute** in Settings | Requested, accessibility | Built |
| P6 | **Funnel analytics**: first habit, mission start/finish, community tab, discover search, friend request, first message, challenge join | Can't improve what isn't measured | Built |
| P7 | Unified mission board (daily/weekly/main/side/boss in one list with difficulty + time + XP) | Missions already exist in `/quests` and `/bosses`; needs a design pass with users | Next |
| P8 | Accountability squads as a first-class object (3–8 people, daily check-in thread) | Needs a migration + RLS + moderation review | Next |
| P9 | Weekly community event surface | Depends on P8 | Next |
| P10 | Prune/merge low-use screens using P6 data | Needs 2–4 weeks of real usage data first | Next |

---

## 4. What changed (this pass)

| Area | Files | Change |
|---|---|---|
| Home HUD | `src/components/hud.tsx` (new), `src/app/(tabs)/index.tsx` | Hero card (crest, level, rank, live XP bar; streak / done today / XP today), one "Next quest" with time, difficulty and XP, "Day complete" ending, nearest-milestone strip, first-quest hint, starter marks for new players. Year wheel moved off Home (still on Streaks). |
| Reward feedback | `src/components/habit-row.tsx`, `src/components/motion.tsx`, `src/store/app.ts` | Each open habit shows the XP it would pay *now* (`habitXpNow`, same rules as the award code); on tap a "+XP" rises from where that chip sat. Hidden from screen readers; still under reduce-motion. |
| Day-complete moment | `src/components/celebrations.tsx` | Ends on a real summary: XP today, streak, level and bar to the next level. |
| Community | `src/app/(tabs)/community.tsx`, `src/components/community/{home,people,challenges}.tsx`, `src/components/feed.tsx` | Five tabs: Home · Discover · Messages · Challenges · Rankings. Discover has one selector (Find · Friends · Requests · Groups). Milestone posts render as activity cards. Old `?s=groups` links still land on Groups. Feed no longer crashes on an empty answer. |
| Onboarding finish | `src/app/(onboarding)/start.tsx` | Introduces the character honestly (Level 1, empty bar) and the first quests with their XP. |
| Sound | `src/lib/sound.ts`, `src/app/settings.tsx` | Volume Low / Medium / High under Sounds (mute = the existing toggle). |
| Analytics | `src/lib/{chat,social,challenges}.ts`, `src/app/mission/[id].tsx`, `people.tsx`, `habit-row.tsx` | `first_action`, `mission_open`, `mission_complete`, `discover_tab`, `discover_search`, `friend_request`, `dm_sent`, `group_join`, `challenge_join/leave`, `challenge_complete`, `sound_volume`. |

All XP, rank and achievement rules are unchanged: the store still awards, caps and validates exactly as
before, and server-side rankings still use server-verified XP only. No migration was needed.

### Art direction note

ASCEND's identity is the hand-built SVG eagle crest that evolves with rank (`components/character.tsx`),
on a black / grey / white palette. This pass deliberately added **no generated character art**: the
available tools cannot produce a consistent, defect-free illustrated character across poses and
animations, and a half-consistent one would undercut the premium feel. If an illustrated (e.g.
anime-inspired) hero is wanted, it needs a human illustrator with a character sheet (turnarounds,
expressions, rank variants) and a rigged format (Rive or Lottie), then integration here.

---

## 5. Analytics — the funnel to watch

Events (all names/props pass `telemetry-core` rules: no free text, no ids):

`onboarding_done → habit_complete (first) → mission_open → mission_complete → community_section →
discover_search → friend_request → dm_sent → challenge_join`

Plus `first_action` (one-time, with `kind`), `sound_volume`, and the existing `screen` and
`app_open`. Useful queries (Supabase SQL):

```sql
-- Day-0 funnel: share of new sessions reaching each step
select name, count(distinct session) from app_events
where at > now() - interval '14 days'
  and name in ('onboarding_done','first_action','mission_complete','community_section','dm_sent','challenge_join')
group by name order by 2 desc;

-- Where people leave: last screen of each session
select props->>'screen' as last_screen, count(*) from (
  select distinct on (session) session, props from app_events where name = 'screen' order by session, at desc
) t group by 1 order by 2 desc limit 20;
```

---

## 6. What still needs real people (not done — cannot be done by code)

No user testing has been run on this redesign. Run a moderated test with 5–8 people (new users, not
the original 40) before deciding it works. Tasks, in order, with what to record:

1. Open the app — "What do you think you should do here?" (record: first tap, seconds to first tap)
2. Complete your first habit (time; did they notice the +XP? ask "what just happened?")
3. Start and finish a mission (time; any back-navigation)
4. "How do XP and levels work?" (correct / partly / wrong)
5. "Where is your progress?" (time, path taken)
6. Find another user and message them (time, wrong turns)
7. Find and join a challenge (time, wrong turns)
8. Move around Community without help for 2 minutes (note hesitations)
9. "What, if anything, would make you open this again tomorrow?" (verbatim)

Score each task success / with help / fail. Compare against the same tasks on the old build
(`git stash` of this change) with 3 people to have a baseline. Then check P6 analytics for a week:
day-1 return rate and first-mission completion are the two numbers that matter most.

---

## 7. Visual redesign pass (anime RPG direction, from the approved welcome screen)

**Design system** (`src/theme/index.ts`, `src/components/ui.tsx`, `rpg.tsx`): blue-black charcoal
surfaces, white type and white primary buttons (as on the welcome screen), one steel-blue accent
(`colors.steel` #8FB0E8, `steelDeep`, `steelGlow`) for progress, highlights, toggles and "you" states.
Gold is reserved for legendary and boss rewards. New `Eyebrow` (the welcome screen's rule + spaced caps).
Secondary buttons use the welcome screen's smoked-glass style. Every progress bar is the steel fill.

**Character:** `src/components/player-portrait.tsx` shows Kael from the approved key art with calm
breathing and a backlight that swells on real XP gains. It is a stand-in slot: the animated rig
(`src/characters/CharacterView`, built in a separate session) replaces it in the Home hero and the
level-up, rank and boss reveals when ready.

| Screen | Change |
|---|---|
| Home | Cinematic hero: character, title, name, rank crest, LV and XP bar; habit actions and states in steel (each habit's own colour only on its icon). |
| Character | Full showcase: equipped backdrop, aura and frame visibly change it; locked cosmetics show requirement and live progress. |
| Journey | New default **Path** tab: the seven-rank ascent with reached / current / next / locked states, exact requirements for the next rank and rank unlocks. |
| Level-up / rank / boss | Full-screen character reveal on black. |
| Progress, Rankings, Community feed | Steel bars, "you" rows and milestone badges. |

**Not yet redesigned beyond the shared tokens:** habit detail and calendars, achievements badge art,
messages and group chats, user profiles, quit counter / break habits, utility screens. **Not possible
here:** Spine (no editor/licence, no React Native runtime), authoring Rive files, new illustrated
environments or badge art to the approved standard without the user's go-ahead on generation, and
testing on real Android/iPhone devices.

### Messages and profiles (follow-up pass)

| Screen | Change |
|---|---|
| Messages inbox | One list with hairline dividers instead of a card per chat; unread = bold name, steel time and count (muted chats grey); groups show a group emblem, not initials; "New group" is a + button beside Chats / Requests; the encryption note appears once. |
| Chat thread | Your bubbles deep steel with white text, theirs charcoal; steel read ticks, quote bars and send button; hairline header; in groups the sender's name shows once per run of messages. |
| Player profile | Hero panel: large avatar in their rank colour, rank/title eyebrow with crest, name, @username, country, online state, streak, bio, and one stats strip. One primary action (Message for friends, otherwise Add friend / Accept), the rest secondary. Skills and badges as chips. Fixed the crest rendering inside a black square on web. |
| Your Profile tab | Opens on your character (shared `CharacterBanner`, also used by Journey → Path) instead of an initial in a ring. |
| Avatars | Charcoal fill, level badge in the HUD style (black with steel edge). |

Other players are shown with their own photo or initials, never with Kael: the character art is yours, and
using one face for everyone would misrepresent real people.

---

## 8. "More fun, engaging and rewarding" pass (Dec 8 2026)

The brief asked for a long list; most of it already existed and was kept as is (see the map below).
This pass adds only the real gaps, and keeps Home calm: no new pop-ups on an ordinary tap, no
randomness in rewards, nothing that punishes a missed day.

| Change | Files | What it does |
|---|---|---|
| **Feedback ladder** | `src/lib/feedback.ts` (new), `src/lib/sound.ts`, `assets/sounds/{tick,unlock}.wav` (new, from `scripts/sounds/make-sounds.mjs`) | One `feel(moment)` per moment: habit check = light tap + soft glass tick; mission / day done = success + completion chime; milestone, path level, achievement = medium tap + two-note reward; find = same, louder; level / rank / boss = heavy-then-success double pulse + level-up sound; undo = selection tick, silent. Settings → Haptics and Sounds (with volume) still switch each half off. |
| **Level bar** | `src/components/rpg.tsx` (`ProgressBar` `level`, `glintOn`), `src/components/hud.tsx` | On a level-up the Home bar fills to the end and rolls into the new level instead of sliding backwards; each XP gain sends one soft glint along the fill. Off under Reduce Motion. |
| **Finds** (surprise cosmetics, transparent rules) | `src/data/cosmetics.ts` (`days` unlock, `FINDS`, `activeDays`), `src/store/app.ts` (`found`, `find` celebration), `src/components/celebrations.tsx`, `src/components/wardrobe.tsx`, `src/app/character.tsx`, `supabase/migrations/20261213000000_cosmetic_finds.sql` | Waystone frame (active day 7), Starlight aura (21), Low Tide backdrop (50), Hundred Days title (100). An active day is any day with real XP; days need not be in a row and are never lost. Revealed with a small card the first time; the rule and live progress are always listed in the wardrobe. Older saves that already passed a threshold get it quietly, so nobody gets a pile of pop-ups. Cosmetic only, never sold. |
| **Coach line** | `src/lib/coach.ts` (new), `src/components/hud.tsx` | Day complete on Home now ends with one personal line built from real data, in the chosen tone: a skill path about to level ("Discipline is 40 XP from level 4 — Routine Builder."), what today trained, or this week's workouts. Between midnight and 5:00 it only ever says to sleep. |
| **Fresh missions** | `src/lib/coach.ts` (`freshMissions`), `src/components/hud.tsx` | After the plan is done, up to two optional short missions from the player's own paths that were *not* trained today (least-trained this week first). They become ordinary to-dos (normal task XP rules and daily cap). Hidden within 90 minutes of bedtime, after 23:00, before 5:00, and once the daily XP cap is reached. Labelled "Optional — your day already counts." |
| Lint | `src/components/onboarding.tsx` | Removed a duplicate `borderWidth` key (the later value already won). |

**Already in ASCEND before this pass (kept):** +XP float from the tapped check, Home HUD and live XP
bar, full-screen level / rank / boss / day-complete moments with Kael's clips, streak milestones,
skill paths and nodes (`/tree`, Journey → Path), goals with milestones, daily / weekly / main / side /
boss / event quests (`/quests`), challenge templates and friend challenges, events with dates,
leagues and seasons with fair promotion, guilds, feed reactions and comments, cosmetics with level /
rank / boss / points / premium unlocks, pause (1–7 days, streak safe), comeback mode, daily XP cap,
private sensitive habits, sound volume, haptics and reduce-celebrations settings.

**Verified:** typecheck, lint, `tests/db/points.test.mjs` (catalog matches the server, incl. finds).
Screens checked at 390×844 in a throwaway headless browser on a fake signed-out profile (Home after a
check, the find card, day-complete overlay, Home day complete with coach line and one fresh mission,
wardrobe find sheet). Nothing was seeded in the shared Browser pane.

**Not verified / still needs people and devices:** haptic patterns and the two new sounds on real
Android and iPhone hardware (the web build has no haptics); whether the tick is pleasant after 30 taps
(listen on device; regenerate with the script if not); whether fresh missions get used or ignored
(add `fresh_mission_take` telemetry if wanted); character reactions on Home (needs the animated Kael
rig to match the approved key art, see section 7).

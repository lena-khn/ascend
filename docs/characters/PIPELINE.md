# ASCEND Characters — Production Pipeline & Integration Plan (v0.1)

Status: **approved 2026-12-07.** Decisions: Reanimated cut-out rig; Figma AI credits approved for
image generation; art direction approved with **A01 Kael** first; effects in Reanimated for v1 (no Lottie yet).

## 1. What exists today (inspected 2026-12-07)

| Area | Current state |
|---|---|
| Stack | Expo SDK 58, React Native 0.88, React 19.3, Expo Router, Zustand, Reanimated 4.7, react-native-svg, expo-image. Native `android/` folder present → app already ships as a dev/EAS build, not Expo Go only. |
| Character | `src/components/character.tsx`: an SVG **falcon crest** whose frame grows with rank, on a `CharacterCard`. No figure, no rig. |
| Companion | `src/components/companion.tsx`: eagle badge with 5 moods and a Reanimated bob. |
| Cosmetics | `src/data/cosmetics.ts`: frame / background / effect / title, unlocked by level, rank, path level, boss or achievement count. Earned only; XP never spent. Equip state in `s.character`. Screen: `src/app/character.tsx`. |
| XP / levels | `src/lib/xp.ts` (levels, ranks, daily cap). Awarded **locally first** in `src/store/app.ts`, then synced to Supabase `award_xp()` (idempotent by `ref`, server-side caps). |
| Celebrations | `src/components/celebrations.tsx` `CelebrationHost`: a queue (`level`, `rank`, `boss`, `achievement`, `streak`, `allDone`, `xp`, …) shown one at a time, with reduce-motion and `reduceCelebrations` handling. Sparks are Reanimated views. |
| Motion tokens | `src/theme/motion.ts` — calm, no bouncy springs, reduce-motion required. |
| Animation libs | None beyond Reanimated (no Lottie, Rive, WebView, Spine). |

Good news: the event plumbing in Phase 9 mostly exists already. The celebration queue fires only after
the store write, and de-duplication by `ref` exists on both client and server. Characters should hook
into this queue, not add a second event system or a second XP system.

## 2. Tools available on this machine

| Tool | Present? | Use |
|---|---|---|
| Spine 2D Editor | **No** | Needs a licence (Essential has no meshes; **Professional** needed for mesh deformation and physics, i.e. hair and cloth). |
| Live2D Cubism Editor | **No** | |
| Rive Editor | Not installed (web-based, free tier usable) | |
| Photoshop | **No** (Illustrator 2024, Animate 2023, After Effects 2022/2023 are installed; Krita settings exist but no executable found) | |
| After Effects | **Yes** | Lottie export via the free Bodymovin plugin (not verified as installed). |
| AI image generation | **Yes, via the Figma MCP** (`generate_image`, gpt-image / gemini models) | **Spends Figma AI credits per image.** Output is one flattened raster per call. |
| Python 3.14, ffmpeg | Yes | Cutting layers, atlases, previews, video renders. |

## 3. Honest limits

1. **Consistency.** AI generators do not hold a character perfectly across separate images. Mitigation:
   generate one multi-view turnaround sheet in a single image, then generate poses with that sheet as the
   reference, and reject drift against the §8 checklist. Expect several attempts per view and some
   manual fixes. Small drift (buttons, strap counts) is likely.
2. **Layers.** Generators output flattened images. A true rig-ready layered file needs each part cut out
   **and the hidden areas painted in** (the shoulder under the arm, the neck under the hair, the back
   hair behind the head). I can cut layers with masks and generate fill-ins per part by inpainting,
   but the result is a **rough cut**, not a professional illustrator's PSD. A human artist pass is the
   honest route to production quality.
3. **Spine.** I cannot run the Spine Editor (not installed, needs a paid licence). I *can* write Spine
   JSON skeleton files by hand or by script (bones, slots, attachment swaps, keyed rotations), but
   without meshes that is equivalent to a cut-out rig, and I cannot open it in the editor to check it.
4. **Spine on React Native.** There is no official Spine runtime for React Native. Options are
   spine-player in a WebView (adds `react-native-webview`, a WebGL context per character, heavier on
   low-end Android) or an unofficial port. The Spine runtime licence also requires the team to hold
   a Spine Editor licence.
5. **Rive** needs the Rive editor to author `.riv` files. I cannot author `.riv` binaries directly.
   The React Native runtime is a native module → new dev build required.
6. **Lottie** JSON I *can* author directly for particle / burst / glow effects and verify on web.
   `lottie-react-native` is Expo-supported (needs a new dev build).
7. **Device testing.** I can test on web here. Android/iPhone (and low-end devices) need a build on
   your devices or EAS; I can't claim device performance until that happens.

## 4. Recommended approach

### Character rendering: a Reanimated cut-out rig now, structured so Spine can take over later

- Parts are PNG/WebP layers (head, hair-front, hair-back, eyes open/half/closed, mouths, brows, torso,
  upper/lower arms, hands, legs, cape, emblem, aura) packed into an atlas.
- A small skeleton file (`rig.json`: bones, pivots, draw order, attachment sets) drives `Animated.View`
  / `expo-image` transforms on the UI thread with Reanimated. **No new native dependency.** It runs
  in the current build, on web, and honours `useReducedMotion()`.
- Clips (`character_idle`, `character_victory`, …) are keyframe JSON on the same bones, played by a
  state machine (`idle ⇄ reaction → idle`) with crossfades so poses never snap.
- The file layout mirrors Spine's model (bones / slots / skins / animations). If you later license Spine
  Pro and hire an animator, the same layered parts import into Spine and the `CharacterView`
  component swaps its renderer without the app code changing.

Why not Spine first: no editor, no RN runtime, WebView cost on low-end Android, and I could not verify the rig.
Why not Live2D: portrait-only motion, commercial licence by revenue, also WebView-only on RN.

### UI animations: Reanimated + SVG now; Rive later, only if the design calls for it

XP bars, rank progress, buttons and reward reveals already use Reanimated. Rive would add a native module
for things Reanimated already does well. I suggest keeping Rive out until there is an interaction that
really needs a designer-authored state machine (for example an animated rank emblem), and then authoring
it in the Rive editor.

### Effects: Lottie, hand-authored

`effect_xp_gain`, `effect_level_up`, `effect_achievement_unlock`, `effect_rank_promotion`,
`effect_streak_milestone`, `effect_challenge_complete` as small Lottie JSON files (< 60 KB each), played once,
never looped, and skipped under reduce motion. Adds `lottie-react-native` → **requires a new dev build**.
Alternative: keep effects in Reanimated (no new dependency) and add Lottie only for the level-up burst.

## 5. Event wiring (Phase 9) — using what exists

| Event | Existing source | Character clip | Effect |
|---|---|---|---|
| Habit done | store write → `xp` celebration | `character_habit_complete` | `effect_xp_gain` |
| All missions done | `allDone` | `character_mission_complete` | — |
| Level up | `level` | `character_level_up` | `effect_level_up` |
| Rank up | `rank` | `character_victory` | `effect_rank_promotion` |
| Achievement | `achievement` | `character_achievement` | `effect_achievement_unlock` |
| Big streak | `streak` (big) | `character_victory` | `effect_streak_milestone` |
| Comeback | comeback XP source | `character_comeback` | — |
| App open | `newDay` | `character_welcome` | — |

**Server verification.** ASCEND is local-first: signed-out users have no server, and signed-in users sync
later. Waiting for the network before celebrating would break offline use. Proposal: celebrate when the
**local store commit succeeds** (that is already the source of truth). The server's `award_xp` stays the
authority for rankings and caps. Duplicate animations are prevented by the existing queue plus a
`ref`-keyed "already played" set in the character controller.

## 6. Decisions needed before production starts

1. **Rendering route** — Reanimated cut-out rig (recommended), or Spine (needs a licence, plus an editor and
   an animator, which I can't provide).
2. **Image generation budget** — first character ≈ 25–45 generations (turnaround, portrait, 5 poses,
   expressions, per-part inpainting, retries) on Figma AI credits. Which Figma file / team should it run in?
3. **Art direction** — approve or change `ART_DIRECTION.md`, especially "characters carry the colour,
   UI stays black and white" and the first character, **A01 Kael**.
4. **Lottie dependency** — add `lottie-react-native` now (new dev build) or keep effects in Reanimated for v1.

## 7. First-character milestone (what you will review)

1. Kael turnaround sheet + portrait + 5 poses + expression sheet (raster, reviewed against §8 of the art direction).
2. Layered source (`assets/characters/kael/src/` — per-part PNGs + `layers.json`), honestly labelled "rough cut" if no artist pass.
3. Rig + `character_idle`, `character_victory`, `character_level_up` clips.
4. `CharacterView` on the Home screen, a preview harness on web, a reduce-motion check and a frame-time check.
5. A screen recording of the three clips for review **before** any other character is made.

## 8. Asset layout (proposed)

```
assets/characters/<id>/
  src/            layered source parts (+ layers.json), turnaround, poses, expressions
  atlas.webp      packed runtime parts
  rig.json        bones, slots, skins
  clips/*.json    character_idle, character_welcome, …
assets/effects/   effect_*.json (Lottie)
src/characters/   CharacterView, controller (state machine + triggers), registry
```

## 9. Status — first character (Kael), 2026-12-07

**Built and verified on web (`/character-lab`, dev only):**
- Rig master v3 in the welcome-benchmark style (painted, serious, steel-blue rim), inspected at full resolution
  (face, hands, outfit). Colour fixes in the build: brown straps → black leather, cape lining pulled toward deep blue,
  green spill removed (despill + edge decontamination in `scripts/characters/key.py`).
- 15 parts cut by `scripts/characters/build_kael.py` (exclusive cuts: rest pose recomposes the master to within
  8 px of anti-aliasing). Hidden areas filled: torso sides behind the arms (with a drawn contour), cape behind
  arm/coat (shaded as depth), forearm tops inside the sleeves, legs continue 30 px under the torso.
- Swaps: blink (both eyes), closed smile, parted smile, open hand ↔ fist (separately generated, same style).
- Runtime `src/characters/` (Reanimated only, no new dependency): idle (procedural, non-repeating, blink),
  welcome, habit_complete, mission_complete, victory, achievement, comeback, focus, level_up (+ aura, light column,
  ring, motes). 15 layers animate on the UI thread; paused when the screen is hidden, the app is backgrounded, or
  `active={false}`. Reduce Motion: no idle motion; reactions change the face only.
- Reactions are triggered only by confirmed XP events (`useXpReactions`), deduplicated by event id.

**Not done / honest gaps:**
- Not a hand-painted layered PSD: parts are a scripted cut of one AI illustration with programmatic fills. Hair is
  one piece with the head (no independent hair motion yet); the fringe needs a painted under-layer to move.
- Big arm motions reveal filled areas (torso side, cape) that are plausible but not painted.
- No real Spine rig; no Rive or Lottie files (by decision). Effects are Reanimated views.
- Not yet tested on Android or iPhone hardware, or on low-end devices. Web only so far.
- The rig plays in the full-screen moments (`celebrations.tsx`): level-up, rank and boss (victory), all missions
  done (grounded "done", bust framing). Home, Profile and Character keep the painted key art (`player-portrait.tsx`).
- Reference sheet still to make in the v3 style: portrait, three-quarter, side, poses, expression sheet.

## 10. Motion pass — 2026-12-07

One shared engine (`src/characters/living.ts`) for every character surface: a free-running clock (no
withRepeat or fixed-cycle loops, so nothing repeats exactly), smooth non-periodic noise, an asymmetric breath
(in about 40 %, out about 45 %, a short rest, with drifting pace and an occasional deeper breath), and damped springs.
The clock pauses off screen and in the background, and never runs with Reduce Motion.

- **Rig** (`CharacterView`): spring follow-through on the head, cape, pauldron and forearms (they lag, swing and
  settle; the cape and forearms hang against the body's lean). A reaction that interrupts another crossfades
  over 0.35 s instead of snapping. Idle fidgets (`FIDGETS` in `clips.ts`: two glances with a blink, a weight shift,
  a sigh, an arm flex, a shoulder roll) play at random every 5–14 s, at ±12 % speed, and never twice in a row.
  `character_mission_complete` is now its own grounded clip, no longer a copy of victory.
- **Fist art** is drawn for a raised arm and looks twisted on a hanging one. It is used only when the forearm is
  up (pump), and it swaps in mid-rise. Focus, flex and mission complete keep the hand open.
- **Key art** (`src/components/kael-art.tsx`, used by the welcome screen and every in-app portrait): same breath,
  weight drift, hair and cape on noise with a lag per piece. In-app, earning XP makes him lift slightly, his hair
  and cape swing once and settle, and the backlight swells.
- **Eagle companion**: hovers on the living clock with a slight bank; mood changes ease in.
- Checked with frame-exact headless captures (30 fps, frame-difference spike check): no snaps in idle, any clip,
  an interrupted clip, or the welcome screen. Web only. Not yet measured on Android or iPhone hardware.

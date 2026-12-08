# ASCEND quality benchmark: the welcome screen

The welcome screen (`src/app/(onboarding)/welcome.tsx`) is the reference for visual quality across ASCEND.
Before a screen ships, compare it side by side with the welcome screen on a 360×640 Android and a 390×844 iPhone.
If it feels less deliberate, it isn't done.

## What makes it work, as rules

**One focal point.** Each screen has one hero: an image, a number or a headline. Everything else steps back.
On the welcome screen it is Kael; the text sits where the art has already faded to black.

**Colour.** Black and charcoal surfaces (`#000`, `#090A0D` at the top of scenes). White for primary actions and
headlines. One cool accent, steel blue `#8FB0E8`, used for small labels, hairlines, rim light and progress, and
never for large fills. No other hues in the UI chrome; characters carry the colour.

**Light, not glow.** Depth comes from soft radial light *behind* subjects (max ~12% opacity) and rim light on
edges. No outer glows on buttons or text. If you notice the effect before the content, it's too strong.

**Type.**
- Headlines: Plus Jakarta Sans Bold, tracking −3.5%, line height 1.08, set as balanced lines (size them from
  the column width, as the welcome screen does). Never let a headline leave a single orphaned word.
- Eyebrow labels: 11 px, semibold, tracking 2.2, uppercase, steel blue, with a 22 px hairline before them.
- Body: 15/22 (14/20 on short screens), `#A7ADB8`, max ~330 px wide.
- Wordmark: Unbounded SemiBold 13, tracking 4.2.

**Spacing.** 24 px side margins on phones. 24 px between text and the action block (18 px on screens under 700 px
tall); 10 to 12 px inside a block. Content never exceeds 460 px wide.

**Buttons.** 54 px pills. One white primary per screen. Secondary is glass (`rgba(255,255,255,0.06)` fill,
hairline `rgba(255,255,255,0.18)` border); ghost is text only. Every press scales to 0.97 and dims, with haptics.

**Motion.**
- One slow clock per scene; every loop completes whole cycles, so nothing ever jumps.
- Idle motion is felt, not watched: amplitudes of 1–2 points, periods of 4–8 seconds.
- Entrances: fade with an 8–14 px rise, 600–1100 ms, ease-out, staggered about 90 ms.
- Nothing moves near the headline or the buttons.
- Reduce Motion turns every loop off and shows the end state.

**RPG layer.** Hint at progression, don't dashboard it. Describe the character or the world ("Kael, Lv 1"), never imply
a visitor's saved data. No cards unless the content is genuinely a card.

**Safe areas and sizes.** Lay out from the real space: measure the content block, then fit the art to what is left
(see the `art` calculation in `welcome.tsx`). Test 320×568, 360×640, 375×667, 390×844 and 430×932. Nothing clips,
nothing overlaps a face, every button is fully reachable.

**Art.** Characters are inspected at full resolution before use: anatomy, hands, eyes and outfit against the character
sheet. Rejected images are kept, labelled, with the reason. Every processing step is a script in the asset's
`source/` folder so it can be rebuilt.

## Each tab has its own job and its own hero

Do not reuse one card template across screens. Kael appears large in exactly two places: Home (in the page,
unframed) and the Character screen (the showcase). Everywhere else he is a small face crop (`PlayerAvatar`).

| Screen | Hero | Composition |
|---|---|---|
| Home | Kael + who you are | Art bleeds into the page, no frame. Today's three numbers on a hairline. One quest panel with the only white button. Habits as a plain list. |
| Journey · Path | The rank crest | Centred crest with faint light behind it, rank name, one hairline bar, then the ladder. No character art. |
| Progress | One number: consistency % | 64 pt figure, slim steel rails for the days, streak as three numbers, one "More" list for everything deeper. Level and rank are not repeated here. |
| Profile | Your face and name | 72 pt avatar, lifetime numbers on hairlines, settings as plain rows. First marks only for players in their first three weeks. |
| Character | Kael, full height | The showcase and cosmetics. |

**Lists before cards.** Rows divided by hairlines (`StyleSheet.hairlineWidth`, `borderStrong`) are the default.
A bordered panel is used only when the content is one actionable object (the next quest).

**Check control.** A 44 pt ring (`rgba(255,255,255,0.34)`) that fills white with a black tick when done, and a
single ring widens and fades. No sparks, no coloured tiles, no XP pills: the reward is plain tertiary text.

**Section labels** are 11 px spaced capitals in `textSecondary` (the steel eyebrow is reserved for one per hero).

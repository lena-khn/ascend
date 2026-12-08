# ASCEND Characters — Art Direction (v0.2)

Status: **aligned with the welcome-screen benchmark (2026-12-07).** The approved welcome Kael
(`assets/welcome/source/kael-master-refined.png`) sets the look; quality rules are in
`docs/design/WELCOME-BENCHMARK.md`. v0.1 described flat cel shading and a smiling Kael; that rig
master was superseded (kept in `assets/characters/kael/src/superseded/`).

## 1. The universe in one line

*Ordinary people who climb.* ASCEND characters are modern-fantasy "Ascenders": people whose real
discipline is made visible as light, armour and wings. They start plain and earn their gear.
That premise ties the art to the existing XP / rank / cosmetic system instead of sitting on top of it.

## 2. Fit with the existing app

The app today is deliberately monochrome: black surfaces, white accent, greys for ranks, a single
muted gold (`#D6B56A`) for legendary items, and soft per-path accents (`pathColors`). The falcon crest
is the brand mark.

Rules that follow from that:

- **Characters carry the colour; the UI stays black and white.** Each character has one signature
  hue used sparingly (eyes, trim, aura). Saturation is capped so a character never out-shouts the UI.
- **Silver → white → gold is the progression language.** Starter gear is matte charcoal/steel;
  higher ranks add silver, then white light, then gold — matching `RANKS` and `COSMETICS`.
- **The falcon is the shared emblem.** Every character wears it somewhere (clasp, pauldron, cloak
  pin, hair ornament). Wings as a motif appear in auras and late-game cosmetics.
- Backgrounds are dark with a single rim light so characters read on `#000` cards.

## 3. Style

| Aspect | Rule |
|---|---|
| Rendering | **Painted cinematic shading** (soft, deep shadows, refined line art), not flat cel. Dark fantasy key-art finish. |
| Line | Refined line; slightly heavier outer silhouette, thin interior lines. No sketchy lines. |
| Proportions | ~7 heads tall, athletic, grounded stance. Not chibi; not hyper-stylised. |
| Face | Detailed anime eyes with two highlights + a soft lower-lid reflection in the signature hue. Small nose, defined jaw. |
| Hair | Large readable clumps (5–9 major locks) so they can be cut into separate rig layers; one hero lock that moves. |
| Lighting | Low cool key light on the face; **steel-blue rim light (`#8FB0E8`) from behind** on hair, shoulders and coat edges. |
| Expression | Default is **calm and serious**. Smiles are earned moments (reactions), never the resting face. |
| Palette per character | 1 base dark, 1 cloth neutral, 1 metal, 1 skin set, 1 signature hue. Max 6 flat colours before shading. |
| Outfits | Modern techwear base (jacket, fitted layers, boots) + one fantasy element (pauldron, gauntlet, half-cape, sash). Armour is lightweight plates, not full plate. |
| Silhouette test | Every character must be identifiable as a solid black silhouette at 64 px tall. |

**Originality.** No copying of existing anime characters, costumes, emblems, weapons or signature
hairstyles. Prompts and reviews must not reference named characters or franchises.

## 4. Proposed first roster (concepts, not yet drawn)

| Code | Name | Role / personality | Signature hue | Distinctive silhouette |
|---|---|---|---|---|
| A01 | **Kael** (m) | Steady, quiet leader. Discipline path. | Steel blue `#8FB0E8` | Messy black hair, long fringe over his right eye; black high-collar long coat with deep-blue piping; eagle pin; ornate engraved pauldron on his left shoulder with medallion clasps and chain; black cape with deep-blue lining; black gloves and steel-edged bracers. |
| A02 | **Rin** (f) | Bright, determined, competitive. Strength path. | Ember `#D9A07A` | High ponytail with split ends; asymmetric jacket; single gauntlet. |
| A03 | **Sora** (f) | Calm scholar. Intelligence path. | Lavender `#A69CD6` | Long straight hair with side braid; long coat with book-strap sash. |
| A04 | **Daichi** (m) | Warm, encouraging. Resilience path. | Moss `#9CC28E` | Broad build, short textured hair, layered scarf, shield-like forearm guard. |
| A05 | **Mei** (f) | Playful creative. Creativity path. | Orchid `#BE9CD9` | Bob cut with ribbon tails; cropped jacket with long trailing sleeves. |
| A06 | **Ren** (nb/m) | Composed, spiritual. Spirituality path. | Pale gold `#D6B56A` | Low tied hair, high-collar robe-coat, wing-shaped shoulder plates. |

Hues are taken from the existing `pathColors` so characters slot into the current theme.
**Proposed first character: A01 Kael** (Discipline is the app's core path and white/steel suits the brand).

## 5. Expressions (per character)

Resting (calm, serious) · Closed smile · Confident parted smile · Blink (open / closed).
Cartoon expressions ("^ ^" eyes, big open laughs) do not fit the painted style and are not used.
**No angry, sad or disappointed expressions** — the comeback flow must stay welcoming.

## 6. Required views per character

Front, three-quarter, side, close-up portrait, plus poses: neutral, confident, focused, victory,
celebration. The **front three-quarter neutral** is the rig master: it is the one cut into layers.
Other views are reference only unless a specific animation needs them.

## 7. Cosmetic evolution language

| Tier | Unlock (existing system) | Visual change |
|---|---|---|
| Starter | start | Matte charcoal outfit, no aura. |
| Steel | level 3–5 | Steel trim, emblem gains ring. |
| Silver | rank Grinder / Disciplined | Silver plates, faint white rim aura. |
| Light | rank Elite / Master | Glowing seams, wing-shaped aura. |
| Legend | rank Legendary, bosses | Gold trim, full wing aura, unique victory animation. |

Unlocks are never removed and are never auto-equipped.

## 8. Review checklist (for each character)

- [ ] Reads as the same person in every view (face, eyes, hair clumps, proportions, outfit).
- [ ] Silhouette test at 64 px.
- [ ] Signature hue used in ≤ 3 places.
- [ ] Falcon emblem present.
- [ ] No resemblance to an existing named character.
- [ ] Hair and clothing drawn in separable clumps (rig-ready).

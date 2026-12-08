# Welcome screen art: Kael

Kael is the ASCEND protagonist. This folder holds his **key art** (cinematic, painted lighting) used on the
welcome screen. The in-app cut-out rig in `assets/characters/kael/` is a separate asset set.

## Files the app uses
| File | What it is |
|---|---|
| `kael-hero.webp` | The hero illustration, 1024×1536. Bottom 18% eased to pure black so the headline sits on it. |
| `kael-hair-top.webp`, `kael-hair-left.webp`, `kael-hair-right.webp` | Hair locks cut from the hero, with soft edges and the background around them, so they can sway without opening gaps. |
| `kael-cape.webp` | The free edge of the cape, cut the same way. The pauldron and clasp are excluded and stay rigid. |
| `kael-rim-glow.webp` | Rim-light layer extracted from the hero (face masked out, so the eyes never glow). Its opacity breathes softly. |

All six files total about 245 KB.

## Sources (`source/`)
| File | What it is |
|---|---|
| `hero-candidate-2-approved.png` | Untouched approved generation: the master. |
| `kael-master-refined.png` | Master after the clean-up pass. Every app file is built from this. |
| `hero-candidate-1-rejected.png` | Rejected: malformed fingers on both hands. Kept for reference only, never ship it. |
| `refine_master.py` | Clean-up pass: removes the generation grid in smooth areas only, adds a fine dither so dark gradients don't band on OLED, crisps the lineart with a thresholded unsharp mask, cools the deepest shadows slightly. No repainting. |
| `make_assets.py` | Builds `kael-hero.webp` and `kael-rim-glow.webp`. |
| `make_motion_layers.py` | Builds the four sway layers and `motion-layers.json` (crop boxes and pivots, mirrored in `LAYERS` in `src/components/welcome-hero.tsx`). It also renders both extreme poses and a difference map, and prints how many face and pauldron pixels move (both must stay at 0, apart from the hair beside the jaw). |

Rebuild everything (Pillow, NumPy, SciPy):
```
python source/refine_master.py source
python source/make_assets.py . <preview.png>
python source/make_motion_layers.py . <preview-dir>
```
If you change a region in `make_motion_layers.py`, copy the printed boxes into `LAYERS` in `welcome-hero.tsx`.

## How the art was made
Generated with Figma AI (`gpt-image-2.5-sunburst`, Figma file "ASCEND – Kael hero art"), framed from the waist up
with hands out of frame to avoid hand defects. Inspected at full resolution: the face, eyes, hair and outfit
(blue piping, eagle pin, left pauldron, blue-lined cape) match the turnaround sheet.

## Idle motion (`src/components/welcome-hero.tsx`)
One 24-second clock drives everything. Each motion completes a whole number of cycles in 24 s, so the loop never jumps.
- Breathing: the figure rises 0.6% from the waist, 4.8 s per breath.
- Hair: three locks sway from their roots (at most about 5 source px at the tips), each at its own phase, so they lag like real hair.
- Cape: the free edge drifts on a 6 s rhythm.
- Gust: a 24 s envelope makes all sway 22% stronger or weaker, so it never feels mechanical.
- Rim light breathes over 8 s; seven far motes and three soft near motes drift past; a faint haze drifts in front of the waist.

With Reduce Motion on, none of it runs and the scene appears without animation. No new dependencies: Reanimated, expo-image, react-native-svg.

## Known limits
- The hero is 1024×1536. On 3× phones it is shown slightly upscaled. A higher-resolution master needs a human
  paint-over or image-to-image generation, neither of which is available here.
- There is no blinking. It needs painted closed-eye frames that match this exact face.
- Sway is a skew from each piece's root, not full mesh deformation. For larger hair or cloth motion, move to
  Skia (a runtime displacement shader) or Rive (a mesh rig). Both need a native dependency and a new dev build.

# Rolluminati design guide

## What the player should notice first

During the countdown the two portraits frame the wager. The six jewels describe the round, the dial marks the current ten seconds and the painted plaques compare live pips. The large numerals show who would earn the next second. The small figures and thin divided bar show who has already earned control. A six can turn the next sample. It cannot buy back a lost second.

The uncertainty of a shared roll queue is the heart of the duel. Every throw gives the rival information, spends a finite die and may expose a new elemental boundary. Keep the queue, opponent inventory and die lifetimes visible. Do not assign pips to tray dice. Never infer control from visual animation progress.

## Art direction and references

Night opens in a starry, candlelit salon with fox and raven in a quiet standoff. Red poppies, worn edges, asymmetric leaves and the curve of a feather carry into the controls. Day changes the palette to translucent lake blues, stained glass and ivory. Give bright light to the portraits, use deeper teal behind text and reserve Tiffany glass for daylight. A shift in the light never rerolls the board. The three other prints in the Atelier are optional studies.

The sinuous profiles and worn metal follow the material references in the Met's [Art Nouveau essay](https://www.metmuseum.org/it/essays/art-nouveau). For day, study the tonal variation between individual pieces of glass in Tiffany Studios' [Tulip lamp](https://www.metmuseum.org/art/collection/search/20631). Use recognizable leaves, stars, metal fasteners and real die faces. Avoid invented sigils.

The comparative review looked at how [Dicey Dungeons](https://diceydungeons.com/index.html) associates dice with characters, how [Die in the Dungeon](https://store.steampowered.com/app/2026820/Die_in_the_Dungeon/) groups dice into a board, and how [King of Tokyo Duel](https://mobile.boardgamearena.com/gamepanel?game=kingoftokyoduel) presents two rivals. These were visual references. No art, audio or rules were imported from them.

## Palette

| Role | Night | Day |
| --- | --- | --- |
| Setting | Ink `#13110e`, nocturnal blue washes, oxblood enamel | Ivory glass, lake teal, poppy red |
| Reading surface | Brown-black over Eclipse felt | Deep blue-green over Vitrail felt |
| Primary and secondary copy | Bone `#f1ddba` and parchment `#c5af8d` | Ivory over teal, dark ink over light glass |
| Player and rival | `#94e6d3` and `#ffb799` | `#dcffb1` and `#ffd1b6` |
| Metal | Worn brass `#cea56b`, charcoal recess, cream edge | Same cast metal with cooler reflections |

Always identify the two sides in words. Element glyphs, captions and queue position accompany color. A flash belongs in the temporary announcement area. The underlying score and HP remain readable. Preserve the thin dark inset and rolled metal caps on every HP scale.

## Lettering and spacing

The bundled Fontsource packages supply these Google Fonts locally.

| Typeface | Purpose |
| --- | --- |
| [Almendra](https://fonts.google.com/specimen/Almendra) | Character names, navigation, dialogue titles, clock |
| [Alegreya Sans](https://fonts.google.com/specimen/Alegreya+Sans) | Explanations, die labels, tabular readings |
| [Cormorant Garamond](https://fonts.google.com/specimen/Cormorant+Garamond) | Large pips and italic commentary |
| [Grenze Gotisch](https://fonts.google.com/specimen/Grenze+Gotisch) | Numbered countdown |

- The title is part of each illustrated cover. Keep only one accessible name for it. Never stretch a character thumbnail independently of its eye landmarks.
- Match both title plates at the same width, with each at its native height. The night painting is 864 × 1821 and the glass is 863 × 1823. At wide ratios both are 1586 × 992. Anchor motion to that specific painting. The menu uses the remaining viewport, and its controls stay reachable without scrolling on tested phones.
- The four corners of each cast and table frame have 180 × 180 source pixels. [Felt sizing](../src/felt.css) scales those squares uniformly and extends only the stems and cloth between them. The optional herbal print has no mobile original and uses a centered crop. The sky medallion and the Menu glyph must each have a square containing box. [Proportion tests](../tests/proportions.spec.ts) exercise 13 sizes with both sets of artwork.
- Start at 390 × 844. Verify 320 × 568, 360 × 740, 375 × 667, 414 × 896 and 430 × 932. Use dynamic viewport height and safe-area insets. Keep action text on one line and descriptions in the flexible area.
- Favor a 44 CSS pixel hit area. Decoration can overhang the box and ignores pointer events. If detail must give way on short displays, remove the biographies before shrinking names. Preserve keyboard focus rings.
- The clock belongs at the viewport midpoint between the two pairs of controls. Keep the control time directly below the name on each team plaque.
- At compact landscape heights, the cast and kit use two columns. The board compresses portrait and health into a horizontal strip and places the dice in a single row. Test the maximum eleven-slot tray with the queue full. A resize changes geometry in place, preserving the match and WebGL scene.

Fire uses ruby enamel (#cf1935 on flat faces, #f51636 before 3D lighting). Ground keeps its saddle brown (#8b4513). Fire’s inset glaze preserves the brass rim and ivory flame. Compare both [dice editors](../RULES.md#combat-clock-and-dice) after changes to lighting or materials.

The zone uses blue for the local seat and orange-red for the rival in both palettes. On a tie it returns to grey. The strength of the light is the difference in pip totals divided by their sum. The two numbers and caption always identify the leader independently of colour. The strip below the totals instead records banked control seconds.

## Animation and sound

- The cover joins separately registered head, wrist, finger, ear, pupil and botanical regions to the original print. Each orientation has separate landmarks. Highlights and dust come from a transparent procedural canvas. Keep the candle and its reflected light in phase. The eclipse brightens over a nominal 6.8-second cycle with a slight variation in speed. The outer rays trail the inner light by roughly half a second. Daylight uses a separate ruff, cravat, ear movement and reflections in both eyes.
- Each character cycles through ten casting idles and six invitations. The in-game portrait uses four expressions and a shuffled repertoire of 48 two-part gestures per expression, adjusted for each species and light. These are procedurally performed combinations of authored movements. Keep the default composed. Sustained control triggers the stronger expression. HP and recent damage drive the injured and exhausted looks. [Expression changes](../src/expression.ts) use a registered pair of prints. The incoming face lifts through the outgoing sitter’s blink. The front layer alone changes opacity, so the felt never shows through the face. A faster interruption keeps only the last requested expression. Six kinds of game action add their own three-way reaction to the idle phrase. That makes 226 repertoire entries per animal in each light, including 192 combat idles, 16 casting phrases and 18 reactions. Both palettes use shared motion primitives. Larger excursions take logarithmically more time. The eyes lead, the head follows and the muzzle and ears settle slightly later.
- [Relief lighting](../src/relief.ts) derives a bounded height map from the actual control crop. Only the active control needs a moving lamp. Keep automatic glints rare, the gear slow and the mute stroke reversible.
- The lighting handover lasts 3.6 seconds. Both paintings stay registered during a dissolve through warm shadow. The transition sound occupies the dip between the two piano parts. A small mask extracted from the lettering lets the reflection follow the painted strokes. Spectral detail and wildlife have separate cooldowns. [Audio and credits](AUDIO.md) describes the two scores, ambience, wildlife and control banks.
- Three.js owns the rolling cubes. A single UV atlas per enamel keeps each die to one mesh. Seeded launch position, spin axis, turn count, rebound and final rock bring each die to its engine-selected face. Three arcs lose height with each contact. The last compresses to rest on the felt. A throw never consumes gameplay randomness to choose its motion. The renderer draws all contact shadows in one instanced pass. Opening and subsequent flights last 500 and 800 ms respectively, after preparation. Both WebGL and native CSS join at the current point in the roll and freeze for solo pause, saved-game countdowns and wagers. A room’s menu leaves the match live. The DOM remains the accessible source for pips, life and throw order, including during WebGL loss. Expired dice leave scoring and the live DOM at once. A decorative copy fades over 320 ms. Each WebGL copy owns a temporary material so active dice keep their opacity.
- Reduced motion keeps the same controls and rule timing. Do not force audio on an unactivated page. A gesture during preloading can play the rising progress notes.

## Production checks

Start the built server. Then run the profile in a separate terminal without competing test workers.

```sh
PROFILE_URL=http://127.0.0.1:4173 node scripts/profile.mjs firefox
PROFILE_DPR=2 PROFILE_VIEWPORTS=390x844 PROFILE_URL=http://127.0.0.1:4173 node scripts/profile.mjs firefox webkit
PROFILE_DPR=3 PROFILE_URL=http://127.0.0.1:4173 node scripts/profile.mjs firefox
URL=http://127.0.0.1:4173 node scripts/portraits.mjs 390x844 firefox
```

The profile reports animation-frame callback spacing through the first and return lighting changes, casting into a duel and rolling dice. Each sample starts on the first touch, after Playwright has waited for the target to settle. The two lighting windows each span four seconds. Check `observedMs` for the duration captured and `firstFrameMs` for the delay from touch to the next animation callback. That delay is reported separately from the gaps between callbacks. Each entry in `slowFrames` gives the start time relative to the touch and the duration of a gap over 33.5 ms. Builds through 194 measured from before the simulated mouse click, which could miss the end of a transition. Rerun a baseline with the same script before comparing versions.

Look for an average near 60 FPS and a p95 below 33.3 ms. Inspect individual stalls too. The canvas atmosphere has a separate cadence, the shared server ticks every 50 ms, and the duel clock uses elapsed time. The frame survey cannot certify hardware refresh, background scheduling, battery throttling or a physical phone's sustained frame rate. The [film guide](FILM.md) records an actual portrait session with the sound mix.

### Edges and focus

Keep teaching examples on the same cloth as the copy. Use tapered horizontal rules to separate them, with open sides and space around the portraits. Preserve the metal edges already painted into the dice. Mark contact with diffuse amber at night and sea glass by day, backed by text and the pip loss. Reserve boxed grids for technical data. Keep a distinct keyboard focus indicator even on otherwise frameless controls.

### Checking the two cover paintings

Run the production profile with `PROFILE_COVER_ONLY=1` for the two dissolves. Each direction reports `loops.active` across the whole cover and `loops.hidden` for the obscured painting after the transition settles. Expect zero hidden infinite animations. The count excludes timers, canvas work and finite gestures. The profile silences media and the final Web Audio destination while preserving decoding and mixer activity.

Build 241 measured at 390 × 844, DPR 2, using desktop browser automation. Night to day averaged 56.5 fps in Firefox and 59.6 in WebKit. Day to night averaged 53.0 and 59.7 respectively. Both directions had zero hidden loops. These averages do not establish a minimum frame rate on a phone. Check the per-frame timings and repeat on physical hardware before drawing conclusions about iOS.

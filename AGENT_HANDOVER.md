# Rolluminati agent handover

*Portraits from build 264 · Firefox · 390 × 844* <!-- portraits -->

[Setup and player guide](README.md) · [Combat rules](RULES.md) · [Open questions for Dillon](RULE_ISSUES.md) · [Resolved rules questions](RULE_RESOLVED.md) · [Architecture](docs/ARCHITECTURE.md)

## Build 264

The table frame animates its creatures and flowers, and the medallion entrance has synchronized latch sounds. Daylight water reflections and the heron animation were corrected. The gameplay rules are unchanged. The open and resolved rules questions now have separate registers with the same question numbers.

## Build 263

Fire uses ruby enamel throughout both skies. Check the lit face in dice.ts, the flat pigment in style.css, the inset glaze in inlay.css and the matching highlight in facets.css together. Ground retains its original brown. Compare the two side by side in the dice editor.

## Build 262

The contact glow spans 1.5 die widths. Its pulse changes opacity only, leaving the recoil transform and the loss label independent. Reduced motion keeps a steady light.

## Build 261

Paused solo tables use a dedicated quiet loop per sky. Keep these on Ambience and leave music, battle accents and wildlife suspended. The exchange readout uses the table serif.

## Build 260

The brass arrows under the lane names show placement order on every table. Keep them outside the flex flow so they cannot move a die or change wrapping. The contact light follows the projected die centre during recoil and reflow. Numbers still show the shared landing order. No combat or payout changes.

## Build 259

This release brings together builds 238–259. Build 258 added the shared Feather recovery and Startled studies. Build 259 adds the handover to the illustrated documentation check. The checkout and live Pages site may have different build numbers. Compare [the live marker](https://danmarc247.github.io/Rolluminati/build.json) with [src/build.ts](src/build.ts) before diagnosing a report.

<img src="docs/screens/study-night.png" width="210" alt="Night portrait studies of all four duelists"> <img src="docs/screens/study-day.png" width="210" alt="The same four duelists in daylight">

### What changed

- Dillon’s rulings govern gem six, Campaign carryover, Void consumption, private draws, Heal second wind and timed throws. Preserve the existing grant payouts. A Feather restores 10 HP. Read [RI-005](RULE_RESOLVED.md#ri-005) before changing knockout order.
- [CPU planning](src/cpu.ts) considers future grants, wager capacity and the last safe Void. [Hints](src/hints.ts) evaluate visible settled dice. Neither may look ahead at hidden faces. The lesson under **When to wait → Try a lost gem** demonstrates surviving with 4 HP.
- Steals show the claimant’s rolls, bank or bust and the final winning faces with Hints on. The last gem’s actual damage appears in the recap. A solo reload can skip an unread recap. See [RI-012](RULE_ISSUES.md#ri-012).
- [Temperament](src/temperament.ts) interprets public events. The Atelier cycles nine studies using four painted faces per animal. Reactions, including the Feather rise, belong in presentation code. Leave input and the combat clock independent.
- The [audio mixer](src/sound.ts) leaves space for recorded accents. Use test mode for silent integration runs. The [wildlife audit](scripts/wildlife-mix.ts) checks both codecs. Check new sound material by ear separately with permission.

### Next verification

1. Read [the open questions](RULE_ISSUES.md) before any design work. Keep proposed changes separate from implementation. Dillon owns decisions on the strategic economy.
2. On physical iPhone Safari, check cover width, item-dialog dismissal, the last-roll button at narrow widths, mute and sky transitions. Playwright WebKit is a proxy. Check macOS Firefox at both phone and desktop widths.
3. Compare human Easy and Normal sessions with the [simulated player results](README.md#verify-changes). The casual policy wins 90 of 120 on Easy and 9 of 120 on Normal. Keep the two kinds of evidence separate.
4. Pages hosts solo play. Run the [room server](docs/MULTIPLAYER.md) to test private duels. Never publish without explicit authorization for that release.

### Every build

Increment the number in src/build.ts. Add a matching build heading here with a substantive note about changes, risks and next checks. Review README.md, RULES.md, RULE_ISSUES.md and RULE_RESOLVED.md. Run `npm run build:docs` to compile, replace the Firefox portraits, stamp all five documents and run the unit and room tests. Check the changed screenshots. Run focused silent Playwright regressions and `npm run test:apple` for mobile changes. Follow [AGENTS.md](AGENTS.md) for release checks. Keep the saved-game format independent of the build number.

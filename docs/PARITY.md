# Rolluminati V1 comparison for Dillon

Dillon’s explicit design notes govern the rebuild. The published prototype helps settle questions left open by the notes. The [playable rules](../RULES.md) describe the build, including the complete damage table. This comparison records prototype evidence and the differences required by Dillon’s rulings.

**Text and structure differ.** The detailed inventory covers [setup and menus](TEXT-SETUP.md), [battle and wagers](TEXT-COMBAT.md), and [recaps, progression and scores](TEXT-OUTCOMES.md). See the [original](https://rolluminati.netlify.app/) for its wording. Additional controls, character names, room play, tutorial and the absence of speech in this version affect multiple screens.

## What the two versions agree on

- An empty or tied zone awards no time. A lone 1 takes it. Every whole second, the higher total earns exactly one second of control. The crest on the left belongs to the player. The original renders the lead blue for the player, orange-red for the CPU, and grey for neither. The glow scales with the difference in totals divided by the combined total.
- Eight single-use dice start a round. Tray faces have no combat effect. A throw rolls a fresh six-sided face. Both players share the order of arrival. A die starts counting on landing. A new round restores the opening eight. Grants can raise a round’s supply to eleven.
- Water beats Fire, Fire beats Grass, Grass beats Ground, Ground beats Electric, and Electric beats Water. Contact removes one pip even on a weaker roll. The incoming die may itself be vulnerable. Fire 1 removes Grass 1. Fire 1 against Grass 2 leaves a 1–1 tie. A matching chain can reach the same opposing die again. Generic contributes pips but breaks elemental contact.
- Six ten-second segments run for 60 combat seconds. Each round shuffles exactly one Damage, Heal, Generic, Random, Counter and Wager. Time spent neutral stays in the denominator. The sum of a player’s seconds divided by ten gives purity on a clear win. A 3–2 lead with five neutral seconds wins at 30%. A 0–0 split pays nothing. Any positive tie deals four damage to each, with no other award.
- Clear wins use a base of 18 damage and, for Heal, 12 healing. The multipliers are 0.90 at one through five seconds, 1.05 at six, 1.15 at seven or eight and 1.30 at nine or ten. Round the result to the nearest integer. A perfect win deals 23 and can heal 16. The wager postpones payment.
- Potion heals up to 20. Feather revives at 10. Charm raises each of the next three ordinary faces to at least 3. An unspent charge stays with the item when disarmed at a round break. Void clears both sides. A grant aimed against the rival samples a remaining elemental slot, excludes Generic and falls back to a random element if necessary.
- Exhibition permits mirror matches. Campaign draws the other three duelists in random order followed by the player’s mirror. A new challenger restores both sides to 100 HP. Endless avoids mirrors and gives the rival two different items. Victories add remaining player HP to the run score. The leaderboard is local.

## Gem grade and damage calculations

The [published JavaScript](https://rolluminati.netlify.app/assets/index-Dbnf7qWb.js) contains two calculations. Follow their callers to tell them apart. The identifiers below refer to this bundle only.

| Winning seconds out of ten | Grade | Ordinary grade multiplier | Damage dealt | Heal restored before cap |
| --- | --- | --- | --- | --- |
| 1–5 | Cracked | ×0.90 | 2, 3, 5, 6, 8 | 1, 2, 3, 4, 5 |
| 6 | Refined | ×1.05 | 11 | 8 |
| 7–8 | Flawless | ×1.15 | 14, 17 | 10, 11 |
| 9–10 | Mythic | ×1.30 | 21, 23 | 14, 16 |

- Ordinary settlement reads `Kc` and uses `Math.round(purity × 18 × multiplier)`. Heal also credits `Math.round(purity × 12 × multiplier)`. The prototype wager uses the same damage formula with a separate identical table, `kh`. Its hit applies once, after an exact claimant roll or failed steal. In Redux the ordinary hit applies to Safe Strike and an exact claimant roll only. Seven seconds of winning control gives a 14 HP hit.
- A different helper, `Tp`, computes `ceil(15 × grade × purity × bonus)`, with grades ×1.1, ×1.3, ×1.6 and ×2 and a Damage-only ×1.5 bonus. Its only call fixes Refined, full purity and Damage, giving 30. It runs in a separate pulse and writes different health fields from the ones used by the displayed HP. There is no call from the wager path and no evidence for adding that amount to settlement.
- The offer generator `vm` rolls an integer target from 6 through 16 and independently draws a Potion, Feather, Charm or Void Die with equal odds. Dillon confirmed that the stake is always an item. Exact claimant wins retain the ordinary hit.

## Designer rulings

| Question | Designer description or visible text | Published implementation | Current build |
| --- | --- | --- | --- |
| When does a hit land? | Dillon confirmed that HP falls only at gem resolution. | The clock records control each second. Ordinary HP settles at the ten-second boundary. | Same. Ongoing light and control feedback have no separate HP effect. |
| How long is a die live? | Dillon specifies ten seconds. | Starts at ten, scores before decrement, and scores again when already at zero. A 0.65 s landing can contribute at seconds 1–11. | Exactly ten combat seconds. The same die scores at seconds 1–10 and expires at 10.65 s. |
| Does Cash Out deal damage? | Safe Strike always deals ordinary gem damage without an item. | The result branch closes without damage or item. | Applies the normal hit and checks for revival or knockout. |
| What if the claimant busts? | No HP penalty. The rival gets up to three rolls and must match the target exactly. | Bust costs the claimant 6 HP and ends the wager. | Opens an exact-target item steal with no banked score and no hit. |
| What if the claimant Holds or finishes short? | Bank the claimant’s score. The rival must beat it without exceeding the target. | Holds or a third short roll open that same steal attempt. | A rival can win on any roll that qualifies. Matching the bank on the last roll fails. |
| What does a successful steal win? | The rival gets the wagered item if there is room. Neither side takes damage. | A successful steal denies the original payout. The rival gains no item. | Awards the displayed item to the rival if they have room. Neither player takes damage, even if the rival’s inventory is full. |
| What if the steal fails? | After either a bust or a bank, neither player takes damage or receives the item. | After a bank, a failed steal pays ordinary damage and an item to the claimant if space permits. The prototype has no post-bust steal. | Pays neither player. Going over the target ends the attempt immediately. Finishing three rolls without qualifying also ends it. |
| Can the Heal gem finish a duel? | A clear lethal Heal hit gives the opponent another chance. | A conditional revival branch exists. A natural trigger has not been demonstrated. | A Feather restores 10 HP first. A lethal hit from a clear Heal gem restores the opponent to 2 HP if they have no Feather. A tied Heal uses ordinary tied damage and knockout rules. |
| Should both sides lose at once? | A simultaneous private knockout is a draw, with a rematch option. | The finalizer awards the CPU the win when it sees both at zero. | Check both Feathers first. If both remain at zero, solo awards the win to the CPU and a private duel declares a draw. Both players can agree to a fresh duel in the same room. |
| Which rewards can close a round? | Grant dice should be awarded while there is time to use them. | A grant can appear at the final gem and expires with the round. | Damage, Heal and Wager can appear sixth. Each resolved ordinary hit uses the same grade formula, including a sixth-gem Damage hit. |
| Do unused Campaign items carry? | Items travel with the duelist. Choose which ones to take into the next duel. | Stage supplies are Charm, Potion, Feather and Void in sequence. Intermissions can replace equipment. | Start with one Charm. Keep unused items and remaining charges between rounds and challengers. Equip up to two owned items per match and keep the rest in reserve. |

## Other observed differences

| Area | Published prototype | Current build |
| --- | --- | --- |
| Human and CPU queue | Human inputs stop at three waiting. The CPU append path checks for its own pending throw but lacks the same overall guard. | Both respect three waiting slots. Preparation occupies a slot until reveal. |
| Preparation and flight | Opener is 150 ms plus 500 ms. Other throws are 500 ms plus 800 ms. Timer updates can restart preparation. A pause can hold placement while the visual tumble continues. | Same nominal durations. Pause and wager stop both. At an exact boundary, score, expire and then land. |
| Countdown | A longer introduction precedes some fights. Item callbacks lack a countdown guard. Whether an overlay intercepts a particular click depends on the view. | Numeric solo countdown accepts throw reservations. Items wait for play. No spoken countdown. |
| Cleanup and Void | Dying entries can temporarily occupy the array. A rejected Void can consume the item or fail at capacity. | Zero leaves live scoring immediately. Void spends its item on landing and clears even a full board. Later throws stay queued. A rejected or cancelled Void remains equipped. |
| Wager acknowledgment | The result panel waits for Continue before applying the outcome. | The outcome is computed immediately. Solo waits for Continue before resuming the clock or showing a recap or knockout. Private play advances automatically. |
| CPU and downtime | With no Generic, the original CPU can wait on an empty field. One forecast indexes gems from remaining time. | Normal can use an elemental opener after a delay and considers the current gem. Easy and Hard are separate policies. The shared clock still runs even with no dice left. |
| Setup and rooms | First tray begins empty. Exhibition is local against the computer. | Each animal has its own eight-die hand and two default items. A full default kit must consume an item before accepting a wager prize. Human edits persist per animal, including empty item sets. Exhibition CPU defaults to its selected animal’s opening kit and draws fresh dice for later rounds and rematches. Room players use their own presets and can choose the same animal. See the [duelist preset table](../RULES.md#duelist-presets). |
| Progression | Some original intro, recap and equipment steps run on separate screens. A partially used item can be represented as an object. | A shorter introduction, save and resume, and a compact setup. A partially used Charm disarms and keeps its remaining charges at round breaks and between Campaign and Endless opponents. A saved victory resumes at the outcome before the next equipment choice. |

### Suspicious branches

An early Damage animation computes 30 and writes to health fields inside the game object. The visible HP and ordinary payout handlers use separate state. The animation also looks for an existing owner at the start of a new segment and can mark the segment resolved. A second 30-HP strike was never demonstrated. It is not part of the damage table.

There is a conditional miracle Heal for pending knockouts. The check refers to a segment index that appears on a render prop, and ordinary lethal damage requests immediate finalization. Wager damage also bypasses this immediate flag. A naturally triggered miracle and the precise timing of original lethal wagers remain unverified. Redux checks both Feathers after each complete payout and gives a 2 HP recovery to any opponent still at zero after a clear Heal claim.

## Evidence and limits

On 17 December 2026 the [published game](https://rolluminati.netlify.app/) still loaded [index-Dbnf7qWb.js](https://rolluminati.netlify.app/assets/index-Dbnf7qWb.js). The downloaded file was byte-identical to the inspected copy. Its SHA-256 was `52481c6557a59f9cd3ce4194a0dcf7e1b8649c44e1637eefb7595a5a8ad17239`. The original JavaScript was reformatted with Prettier 3.6.2. The formatted file’s SHA-256 was `2bff3ad4f08fa7203fe2d60c1a1b78393c7c4960bec92507d32e550d1c87e31d`. Neither file ships with the game.

| Check | Result | Scope |
| --- | ---: | --- |
| Gem evaluation | 66 of 66 agree | Every pair of nonnegative controlled-second counts summing to at most ten. Compared winner, tie, grade, grade score and purity. |
| Two-die contacts | 2,592 of 2,592 agree | All six types and all six faces on each side, both throwing orders. Compared each surviving die’s owner, element and value. |
| Historical wager differential | 16,447 of 16,458 still agreed after the first Safe Strike ruling | Before Dillon’s later wager answers. The comparison covered 2,724 distinct decision states for targets 6–16, with a full-purity player-owned offer and free inventory. |
| Final item wager matrix | 17,952 actions across 2,973 reachable decision states per seat | An independent oracle exercises both seats and all targets, legal rolls and holds, steal handoffs, payout ownership and terminal outcomes. A separate case checks a successful steal with full inventory. |

The historical comparison ran the published grading, contact and wager functions in isolation against Redux’s public actions. Before the Safe Strike correction it matched all 16,458 wager transitions. The original 11 differences after that ruling were the pass actions for targets 6–16. The historical count predates both steal rulings and cannot measure parity against the current engine. The final matrix checks Dillon’s rules directly. [Wager matrix](../tests/wager-matrix.test.ts) · [Payouts and contacts](../tests/parity.test.ts) · [Round and queue boundaries](../tests/regressions.test.ts) · [Authoritative room wager](../tests/wagers.test.ts) · [Saved wagers](../tests/snapshot.test.ts)

### Timing observations

Muted Firefox sessions on the original showed about 17.23 seconds of empty field before recap after a single human throw and 14.91 seconds after a rapid eight-throw opening. In the latter case the player had exhausted their tray but the CPU still held dice. The clock kept running. These are two observations, not a population average.

Run `node --import tsx scripts/pace.ts` for current Normal CPU pacing in 40 seeded first rounds per player style. It samples every 50 ms from Roll and counts only combat time. The simulation generates random CPU hands, so these figures do not represent the duelist-specific Exhibition openers. There were no empty-field gaps of at least ten seconds. The longest empty periods were 0.75 seconds with spaced throws and 0.05 seconds with aggressive throws. An empty field has no landed, flying or queued dice. Gaps without a CPU commitment while it still held dice are a different measure and can include live dice on either side. There were 98 such intervals of at least ten seconds with spaced throws and 200 with aggressive throws. These totals count intervals across all 40 rounds, including qualifying tails to round end. [Simulation](../scripts/pace.ts)

The separate knockout benchmark ran 120 duels per condition. A casual policy won 90 against Easy, 9 against Normal and 4 against Hard. The veteran policy won 45 against Hard. Every game reached a knockout. [Winnability tests](../tests/winnability.test.ts)

### Source index

Line numbers refer to the formatted file above. The evidence is indexed for review without redistributing the original implementation.

| Concern | Lines |
| --- | --- |
| Contact order, setup and counters | 9371–9623, 9830–9839, 9901–9933, 10308–10352 |
| Control colour and strength, countdown, early Damage | 12079–12119, 12479–12519, 12553–12608 |
| Wager branches and actual payout | 12628–12776, 17245–17258, 17867–17875, 18003–18056 |
| Grades, payouts, grants and tick order | 12804–13125, 13192–13295 |
| CPU choice, dice, pause, finalization | 10553–10556, 13795–13843, 14072–14182, 14229–14372, 14500–14556 |
| KO, Charm and Void | 14978–15024, 15148–15298 |
| Campaign, mirrors and Endless | 9845–9891, 10880–10917, 15024–15086, 15301, 16288–16395, 16778–16824 |

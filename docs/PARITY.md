# Rolluminati V1 comparison for Dillon

Dillon’s explicit design notes govern the rebuild. The published prototype helps settle questions left open by the notes. The [playable rules](../RULES.md) describe the build, including the complete damage table. This comparison records evidence and unresolved design questions. It does not propose a new mechanic.

**Text and structure differ.** The detailed inventory covers [setup and menus](TEXT-SETUP.md), [battle and wagers](TEXT-COMBAT.md), and [recaps, progression and scores](TEXT-OUTCOMES.md). See the [original](https://rolluminati.netlify.app/) for its wording. Additional controls, character names, room play, tutorial and the absence of speech in this version affect multiple screens.

## What the two versions agree on

- An empty or tied zone awards no time. A lone 1 takes it. Every whole second, the higher total earns exactly one second of control. The crest on the left belongs to the player. The original renders the lead blue for the player, orange-red for the CPU, and grey for neither. The glow scales with the difference in totals divided by the combined total.
- Eight single-use dice start a round. Tray faces have no combat effect. A throw rolls a fresh six-sided face. Both players share the order of arrival. A die starts counting on landing. A new round restores the opening eight. Grants can raise a round’s supply to eleven.
- Water beats Fire, Fire beats Grass, Grass beats Ground, Ground beats Electric, and Electric beats Water. Contact removes one pip even on a weaker roll. The incoming die may itself be vulnerable. Fire 1 removes Grass 1. Fire 1 against Grass 2 leaves a 1–1 tie. A matching chain can reach the same opposing die again. Generic contributes pips but breaks elemental contact.
- Six ten-second segments run for 60 combat seconds. Each round shuffles exactly one Damage, Heal, Generic, Random, Counter and Wager. Time spent neutral stays in the denominator. The sum of a player’s seconds divided by ten gives purity on a clear win. A 3–2 lead with five neutral seconds wins at 30%. A 0–0 split pays nothing. Any positive tie deals four damage to each, with no other award.
- Clear wins use a base of 18 damage and, for Heal, 12 healing. The multipliers are 0.90 at one through five seconds, 1.05 at six, 1.15 at seven or eight and 1.30 at nine or ten. Round the result to the nearest integer. A perfect win deals 23 and can heal 16. The wager postpones payment.
- Potion heals up to 20. Feather revives at 10. Charm raises each of the next three ordinary faces to at least 3. An unspent charge stays with the item when disarmed at a round break. Void clears both sides. A grant aimed against the rival samples a remaining elemental slot, excludes Generic and falls back to a random element if necessary.
- Exhibition permits mirror matches. Campaign draws the other three duelists in random order followed by the player’s mirror. The stage items are Charm, Potion, Feather and Void in order. A new challenger restores both sides to 100 HP. Endless avoids mirrors and gives the rival two different items. Victories add remaining player HP to the run score. The leaderboard is local.

## Designer rulings and open decisions

| Question | Designer description or visible text | Published implementation | Current build |
| --- | --- | --- | --- |
| When does a hit land? | Dillon confirmed that HP falls only at gem resolution. | The clock records control each second. Ordinary HP settles at the ten-second boundary. | Same. Ongoing light and control feedback have no separate HP effect. |
| How long is a die live? | Dillon specifies ten seconds. | Starts at ten, scores before decrement, and scores again when already at zero. A 0.65 s landing can contribute at seconds 1–11. | Exactly ten combat seconds. The same die scores at seconds 1–10 and expires at 10.65 s. |
| What if the claimant busts? | Dillon confirmed that it depends on the random stake. A stolen multiplier can send the hit back at the claimant. | Bust costs the claimant 6 HP and ends the wager. A steal follows a hold or third short roll only. | The old risk branch remains pending exact odds, multipliers and steal conditions. |
| Does Cash Out deal damage? | Dillon confirmed a safe normal attack. | The result branch closes without damage or item. | Safe Strike deals normal damage and no item. |
| What does a steal win? | The opening description mentions wagering for damage or items. | An exact target or failed steal pays grade damage plus an item if space permits. A successful steal denies both. The stealer receives neither. | Same. The stealer must strictly beat the bank without exceeding the target. An equal bank on the final roll fails. |
| Should both sides lose at once? | No explicit tie breaker for a simultaneous knockout. | The finalizer awards the CPU the win when it sees both at zero. | Check both Feathers first. If neither survives, the second seat wins. That is the CPU or private guest. |

## Other observed differences

| Area | Published prototype | Current build |
| --- | --- | --- |
| Human and CPU queue | Human inputs stop at three waiting. The CPU append path checks for its own pending throw but lacks the same overall guard. | Both respect three waiting slots. Preparation occupies a slot until reveal. |
| Preparation and flight | Opener is 150 ms plus 500 ms. Other throws are 500 ms plus 800 ms. Timer updates can restart preparation. A pause can hold placement while the visual tumble continues. | Same nominal durations. Pause and wager stop both. At an exact boundary, score, expire and then land. |
| Countdown | A longer introduction precedes some fights. Item callbacks lack a countdown guard. Whether an overlay intercepts a particular click depends on the view. | Numeric solo countdown accepts throw reservations. Items wait for play. No spoken countdown. |
| Cleanup and Void | Dying entries can temporarily occupy the array. A rejected Void can consume the item or fail at capacity. | Zero leaves live scoring immediately. The fading image cannot score. Queue rejection retains Void. A legal Void clears even a full board and retains subsequent queued throws. |
| Wager acknowledgment | The result panel waits for Continue before applying the outcome. | The outcome is computed immediately. Solo waits for Continue before resuming the clock or showing a recap or knockout. Private play advances automatically. |
| CPU and downtime | With no Generic, the original CPU can wait on an empty field. One forecast indexes gems from remaining time. | Normal can use an elemental opener after a delay and considers the current gem. Easy and Hard are separate policies. The shared clock still runs even with no dice left. |
| Setup and rooms | First tray begins empty. Exhibition is local against the computer. | A ready eight-die tray can be edited. A private room supports two humans, either of whom can choose the same animal. |
| Progression | Some original intro, recap and equipment steps run on separate screens. A partially used item can be represented as an object. | A shorter introduction, save and resume, and a compact setup. Endless transfers unused item kinds between opponents. A partially used Charm retains charges within a match. Carry of partial charges into a new original Endless opponent was not established. |

### Suspicious branches

An early Damage animation computes 30 and writes to health fields inside the game object. The visible HP and ordinary payout handlers use separate state. The animation also looks for an existing owner at the start of a new segment and can mark the segment resolved. A second 30-HP strike was never demonstrated. It is not part of the damage table.

There is a conditional miracle Heal for pending knockouts. The check refers to a segment index that appears on a render prop, and ordinary lethal damage requests immediate finalization. Wager damage also bypasses this immediate flag. A naturally triggered miracle or the precise timing of every original lethal wager remains unverified. The current engine checks both Feathers after each complete payout and ends the fight if a fighter remains at zero.

## Evidence and limits

On 17 December 2026 the [published game](https://rolluminati.netlify.app/) still loaded [index-Dbnf7qWb.js](https://rolluminati.netlify.app/assets/index-Dbnf7qWb.js). The downloaded file was byte-identical to the inspected copy. Its SHA-256 was `52481c6557a59f9cd3ce4194a0dcf7e1b8649c44e1637eefb7595a5a8ad17239`. The original JavaScript was reformatted with Prettier 3.6.2. The formatted file’s SHA-256 was `2bff3ad4f08fa7203fe2d60c1a1b78393c7c4960bec92507d32e550d1c87e31d`. Neither file ships with the game.

| Check | Result | Scope |
| --- | ---: | --- |
| Gem evaluation | 66 of 66 agree | Every pair of nonnegative controlled-second counts summing to at most ten. Compared winner, tie, grade, grade score and purity. |
| Two-die contacts | 2,592 of 2,592 agree | All six types and all six faces on each side, both throwing orders. Compared each surviving die’s owner, element and value. |
| Wager decisions | 16,447 agree, 11 deliberate differences | 2,724 distinct decision states for targets 6–16. Compared offer, legal holds, all six faces, player to act, bank, rolls and terminal result mapping using a full-purity, player-owned offer with free inventory. |

These comparisons ran the published grading, contact and wager decision functions in isolation against the rebuild’s public actions. All 16,458 transitions matched the prototype before the designer correction. The 11 pass cases now deal normal damage, one for each target from 6 to 16. The wager check merged equivalent states by target, phase, totals and roll counts. It checked terminal effects against the independently inspected payout mapping. It did not replay the full browser for each input or measure timing. Ongoing tests include [payouts and contacts](../tests/parity.test.ts), [Dillon’s examples](../tests/battle-audit.test.ts), [round and queue boundaries](../tests/regressions.test.ts), [CPU decisions](../tests/cpu-timing.test.ts) and [browser wagers](../tests/play.spec.ts).

### Timing observations

Muted Firefox sessions on the original showed about 17.23 seconds of empty field before recap after a single human throw and 14.91 seconds after a rapid eight-throw opening. In the latter case the player had exhausted their tray but the CPU still held dice. The clock kept running. These are two observations, not a population average.

Run `node --import tsx scripts/pace.ts` for a separate, reproducible simulation of the current Normal CPU. Forty first rounds per player style were sampled every 50 ms, excluding countdown and wagers. A gap counts at ten or more seconds. With spaced throws, the empty field had 14 such gaps. With aggressive throws it had five. The CPU had one gap of at least ten seconds between commitments while holding dice in each set of 40. An empty field means no landed, flying or queued dice, even if a player has unused dice. The simulation tests the rebuild and does not establish exact original CPU behavior.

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

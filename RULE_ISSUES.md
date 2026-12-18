# Questions for Dillon

*Portraits from build 237 · Firefox · 390 × 844* <!-- portraits -->

[Current rules](RULES.md) · [Player guide](README.md#player-rulebook) · [Prototype comparison](docs/PARITY.md)

Initial review at build 112. Question 9 rechecked at build 117. **No proposed change below is active.** The current answers describe the implementation. Only a designer ruling changes the intended behavior. To reply, give the question number and yes or no. Questions 4 and 5 need a reproduction if the answer is yes.

**Review the end of a round.** Start with the [round recap](RULES.md#between-rounds). Compare the [bonus die](#ri-001) and [Campaign item](#ri-002) examples to see what carries over. For a saved game, compare the [unread result and resumed table](#ri-012).

**Open decisions** · [1](#ri-001) · [2](#ri-002) · [3](#ri-003) · [9](#ri-009) · [10](#ri-010) · [11](#ri-011) · [12](#ri-012) · [13](#ri-013)

**Prototype evidence needed** · [4](#ri-004) · [5](#ri-005)

**Already answered** · [6](#ri-006) · [7](#ri-007) · [8](#ri-008)

The pictures are Firefox captures of the actual game at 390 × 844. The [browser tests](tests/rule-issues.spec.ts) load controlled saves to isolate the last second of play. The casts, face values and random rewards are fixed for the examples. No screenshot alone proves an invisible event or a server decision.

<a id="ri-001"></a>
## 1. Should a bonus die won on gem six expire before anyone can use it?

**Current answer — Yes.** This applies to Generic, Random and Counter grants. It is independent of the Void example in question 9.

**Example.** In Exhibition, the first five gems pass without a leader. The last gem offers a Generic die. At 50 seconds Renard spends Water and rolls 6. The throw lands at 51.3 seconds. Corbeau has no dice left to contest. Renard owns the nine samples from 52 through 60 seconds. Both players survive.

| Before settlement | After continuing |
| --- | --- |
| <img src="docs/issues/late-void.png" width="246" alt="Sixth gem promises Generic, Water leads six to zero with eight seconds banked"> | <img src="docs/issues/fresh-tray.png" width="246" alt="Round two with the original eight slots and Corbeau at 79 HP"> |
| The highlighted sixth gem promises a Generic die. Renard already has eight samples. | The ninth sample dealt 21 damage. The eight starting dice are ready again. There is no ninth die. |

**Why.** [The engine](src/engine.ts) records the grant in resolveGem, then nextGem trims both hands to eight if the duel continues. A knockout ends play before that reset. The [browser test](tests/rule-issues.spec.ts) checks the grant event and the new hand in the same save. The grant always appends a die. The round reset removes it before the winner can throw it.

**Option for review.** Preserve the current payout and label the final grant as expiring at round end. If Dillon wants the die to be usable, carrying just the sixth-gem award into the next round would give its winner an opening advantage and would need a ruling on what happens when the player edits their tray.

<a id="ri-002"></a>
## 2. Should a Campaign player lose a sixth-gem prize before they can use it?

**Current answer — Yes, when the same Campaign opponent survives.** The stage refresh applies to the player. The CPU keeps its own inventory at this boundary. This case is separate from changing challengers, Endless, a full inventory or a failed steal.

**Example.** In stage one, Renard has a Lucky Charm and one free item slot. On the sixth gem, Renard earns nine seconds, stakes the hit and rolls exactly 6 against target 6. Both fighters started at 100 HP. The prize is a Healing Potion.

| Before pressing Continue | Start of round two |
| --- | --- |
| <img src="docs/issues/campaign-prize.png" width="246" alt="Wager won, Healing Potion awarded and Corbeau falls from 100 to 79 HP"> | <img src="docs/issues/campaign-kit.png" width="246" alt="The same opponent has 79 HP, but only the stage Charm remains above the tray"> |
| The receipt says **Prize won · Healing Potion**. The Charm and Potion are visible underneath. | Damage persists. Only the stage Charm remains. At 100 HP the Potion was unusable anyway, but no item action is available on the receipt at any HP. |

**Why.** [finishWager](src/engine.ts) adds the item. [The solo controller](src/match.ts) paints that inventory, runs prepareIntermission, then saves the replacement kit **before** showing the receipt. Reloading at the receipt cannot recover the prize. The [RI-002 test](tests/rule-issues.spec.ts) reads the save while the receipt is still open and checks the next tray.

**Option for review.** If the refresh is intentional, disclose it before choosing **Wager** and on the receipt. Otherwise preserve the final prize in the free slot beside the reissued stage item. That makes the wager useful but changes the next round’s equipment.

<a id="ri-003"></a>
## 3. Should the guest win a private duel if both fighters are knocked out together?

**Current answer — Yes.** At 4 HP each, tie a gem 3 seconds to 3 with four neutral seconds. The tied payout takes 4 HP from each. Neither player has a Feather. Both reach zero. The engine chooses side 1, the computer in solo and the guest in a room.

**Limits.** One Feather makes its owner the sole survivor at 10 HP. Two Feathers restore both players to 10 and combat continues. A fully neutral gem does not cause this tie damage.

**Evidence.** [The four engine cases](tests/battle-audit.test.ts) exercise resolveKnockouts. [Room assignment](server/rooms.ts) establishes the guest’s side. The prototype resolves the solo case only.

**Option for review.** A private draw would remove the seating advantage. It would also require a distinct result and a decision about win/loss records. No draw is implemented.

<a id="ri-004"></a>
## 4. Did the prototype ever deduct 30 HP before a Damage gem settled?

**Unverified.** A prototype animation writes 30 to a separate health field when a segment starts with an owner. The visible HP and ordinary payout use different state. A visual hit is insufficient evidence of a second deduction.

**Evidence needed.** Record the previous segment’s final HP, the first frame and last sample of the Damage gem, and both HP totals after the payout. [Prototype branch notes](docs/PARITY.md#suspicious-branches).

**Recommendation.** Keep Dillon’s answer to question 6. If a clip shows the old deduction, record it as a prototype difference pending separate confirmation.

<a id="ri-005"></a>
## 5. Could a Heal gem rescue a fighter already at zero without a Feather in the prototype?

**Unverified.** The conditional Heal branch appears to use a segment index from a different object. Lethal ordinary payouts normally finish the fight immediately. Wager damage follows a separate path. A Feather revival or a heal applied before lethal damage does not demonstrate this branch.

**Evidence needed.** Record both inventories, the gem index, which hit reduced HP to zero, whether a wager was involved and whether another action was possible. [Source comparison](docs/PARITY.md#suspicious-branches).

**Recommendation.** Keep the documented post-payout Feather check. Do not infer a second revival from an unreachable branch.

<a id="ri-006"></a>
## 6. Does control damage the opponent every second?

**Dillon answered no.** A higher total banks one control second at the sample. HP changes when the gem resolves. For example, nine winning samples on a clear Damage gem deal 21 HP in one payout. A wager delays the hit until the choice or outcome. See [the payout table](RULES.md#claiming-gems).

<a id="ri-007"></a>
## 7. Does a claimant bust immediately cost six HP?

**Dillon answered no.** V1 offers only item wagers. Passing takes the ordinary safe hit without the item. Busting transfers the attempt to the opponent, including when the CPU was the claimant. There is no immediate six-point penalty or multiplier wager.

<a id="ri-008"></a>
## 8. Does a failed steal pay the original claimant?

**Dillon answered no.** With target 10 and a bank of 6, the thief needs 7–10. After a bust there is no bank, so only 10 within three rolls succeeds. Failure in either case gives neither player damage or an item. A successful thief gets the item if there is space and deals no hit. A claimant who hits the target exactly wins outright without a steal.

<img src="docs/screens/steal.png" width="238" alt="Practice steal after a bust, rolling four and six for an exact ten">

The [practice sequence](tests/game.spec.ts) demonstrates the difference between beating a bank and matching the target after a bust. See [wager rules](RULES.md#wager).

<a id="ri-009"></a>
## 9. Should an accepted Void be spent even if it cannot land before round end?

**Current answer — Yes.** A full queue rejects Void and keeps the item. This question concerns a legal throw into an empty queue, in an ordinary nonlethal sixth gem. Void takes 1,300 ms here. It consumes the item at acceptance and clears the table only at landing.

| Time accepted | Scheduled landing | What happens |
| --- | --- | --- |
| 58.699 s | 59.999 s | Clears both sides before the final control sample. |
| 58.700 s | 60.000 s | Sample and reset occur first. No Void clear. |
| 59.000 s | 60.300 s | The reset cancels the pending throw. No Void clear. |

<img src="docs/issues/late-void.png" width="238" alt="Void is in the queue beside the gem counter with under one second left">

The tiny die beside the gem counter marks the pending Void. The inventory is already empty. The old Water die still counts. [One-millisecond engine cases](tests/battle-audit.test.ts) check the actual clear event, since the table looks empty after reset in all three cases. [Browser evidence](tests/rule-issues.spec.ts) also checks the saved inventory.

**Build 117.** With hints on, an available Void reads “Too late” if it would arrive at or after reset, including the time taken by earlier rolls. You can still use it. The [Hard CPU tests](tests/strategy.test.ts) check that it saves Void at 58.700 seconds and can use it at 58.100 seconds to prevent a lethal reversal.

**Option for review.** Refusing the use would preserve the item but change which actions are legal. A Campaign stage refresh can independently replace equipment.

<a id="ri-010"></a>
## 10. Should a delayed private throw spend a die from the next round?

**Current answer — Yes, if the slot is valid and available on arrival.** The room client sends a slot without a round number. In the [loopback test](tests/rooms.test.ts) the guest prepares a throw of slot index 2, the third die, at 59.950 seconds. The test holds that input until the server clock reaches 60.000 seconds. The previous gem resolves normally and both clients see that third slot spent in round two. A bonus slot absent from the new tray would fail validation instead.

**Why.** [The room server](server/rooms.ts) advances time before applying the message. [The client](src/network.ts) includes revision information for item and wager requests but omits it for throws. This differs from question 9, where the action was already accepted before reset. The test controls message timing, not real internet latency.

**Option for review.** Send the round seen at tap time and decline stale throws with a refreshed board. This preserves the new hand but can discard a tap on a slow connection. A choice is needed before changing server acceptance.

<a id="ri-011"></a>
## 11. May Endless draw the same rival twice in a row?

**Dillon’s clarification.** Endless is a prototype for testing and tuning combat. It lets players keep fighting without repeatedly returning to the menus. The streak gives them a reason to try another duel while the larger game is in development. Dillon did not specify whether to prevent consecutive draws. This question can wait until rival variety matters to a playtest.

**Current implementation — Yes.** After the mirror victory, Renard can meet Corbeau in match five and immediately meet Corbeau again in match six. These are separate matches with fresh HP and a new equipment step. This is different from continuing another round against the same rival.

**Evidence.** [advanceCampaign](src/campaign.ts) excludes only the player. The [consecutive-rival test](tests/campaign.test.ts) draws opponent 1 twice for player 0.

**Option for review.** Keep independent draws for equal odds on each match. Excluding the last rival would improve variety, but would leave only two possible opponents after each win.

<a id="ri-012"></a>
## 12. Should resuming a solo duel restore an unread wager result and any pending round recap?

**Current answer — No.** To reproduce the behavior first recorded in build 131, claim gem six in round one, choose Safe Strike and reload while the result still says **Continue**. Select **Resume duel** and continue the saved match. Round two begins after the countdown. The result, recap and opportunity to change the tray have all been skipped. Staying on the original page and pressing **Continue** would have opened the recap.

**What persists.** In this example Corbeau takes 21 damage and remains at 79 HP. The strike is applied once. The [match controller](src/match.ts) saves the next round before displaying the result. The [snapshot](src/snapshot.ts) holds the resolved game but lacks the pending acknowledgement and previous six gems. This concerns an interrupted solo session, separate from [Campaign inventory replacement](#ri-002).

| Before reloading | After resuming |
| --- | --- |
| <img src="docs/issues/unread-receipt.png" width="240" alt="Round one Safe Strike receipt with Continue still available"> | <img src="docs/issues/receipt-resumed.png" width="240" alt="Live round two with Corbeau still at 79 HP"> |

**What to compare in the pictures.** Follow Corbeau’s HP across the reload and check the round number. The second picture shows the next live round. Compare it with the [normal recap](RULES.md#between-rounds), where the player can still review the six previous claims.

**Evidence.** The [reload test](tests/rule-issues.spec.ts) reproduces the skip in Firefox, Chromium and mobile WebKit. The [uninterrupted round test](tests/rounds.spec.ts) verifies the normal path.

**Option for review.** Save a validated summary of the already resolved wager and previous round alongside the duel. Restore those screens in order before restarting the clock. Clear each summary on acknowledgement without rolling, granting prizes or dealing damage again.

<a id="ri-013"></a>
## 13. Should Hold remain available even though it never improves the claimant’s odds?

**Current answer — Yes.** Hold remains available after the first or second roll below the target. This question concerns the claimant after accepting an item wager. Safe Strike is a separate choice made before rolling.

<img src="docs/issues/hold-five.png" width="260" alt="The player has rolled 2 and 3 toward a target of 6 with one roll left. Both Roll and Hold are available.">

**Example first checked in build 201.** In Exhibition, both duelists have room for the Potion. You rolled 2 and 3. Holding at 5 gives the rival three fresh rolls to beat 5 without exceeding 6. Only 6 works. Rolling a 1 instead lands your attack and awards the Potion. Any other face busts, costs no HP and gives the rival the same exact-six attempt as holding. A failed steal pays neither duelist. Holding gives up a one-in-six chance to win here.

**Why it generalizes.** A higher bank narrows the rival’s winning totals. Busting narrows them to the target alone, which already beats every legal bank. A direct match wins outright. After one roll, you can still hold after the next roll if it falls short. After two rolls, the game banks a short third roll automatically. Rolling can therefore tie Hold in value, for example when the target is unreachable and neither inventory can take an item. Hold can still save real time.

**Evidence.** The [engine comparison](tests/strategy.test.ts) checks 2,274 next faces across every reachable one- and two-roll prefix for targets 6 through 16. The [odds test](tests/steal-odds.test.ts) checks each bank against all 216 possible three-roll sequences. The [portrait test](tests/rule-issues.spec.ts) plays the pictured Hold.

**If no.** One option for Dillon to consider is omitting Hold while preserving the automatic bank on the third roll. That would remove a player choice and needs a ruling. No change has been made to either action.

## Review procedure

For each release, compare the affected engine, server, controller, saves, tutorial and both rules documents. Re-run the boundary tests and refresh the [portrait evidence](docs/issues/) with `npm run build:docs`. Preserve each question number. Add the date and source of a ruling when confirmed. A passing test establishes what happens today. It cannot establish the designer’s intent. See the [capture instructions](README.md#refresh-the-illustrated-guide).

# Questions for Dillon

*Portraits from build 242 · Firefox · 390 × 844* <!-- portraits -->

[Current rules](RULES.md) · [Player guide](README.md#player-rulebook) · [Prototype comparison](docs/PARITY.md)

Initial review at build 112. The latest rulings shown below govern the rebuild. Where an original prototype behavior remains unverified, the notes specify what a reproduction would need to show.

**Review the end of a round.** Start with the [round recap](RULES.md#between-rounds). Compare the [last Damage gem](#ri-014) and [Campaign item](#ri-002) examples to see what carries over. For a saved game, compare the [unread result and resumed table](#ri-012).

**Current behavior awaiting a ruling** · [11](#ri-011) · [12](#ri-012) · [13](#ri-013)

**Prototype evidence needed** · [4](#ri-004)

**Designer rulings** · [1](#ri-001) · [2](#ri-002) · [3](#ri-003) · [5](#ri-005) · [6](#ri-006) · [7](#ri-007) · [8](#ri-008) · [9](#ri-009) · [10](#ri-010)

**Verified payout** · [14](#ri-014)

The pictures are Firefox captures of the actual game at 390 × 844. The [browser tests](tests/rule-issues.spec.ts) load controlled saves to isolate the last second of play. The casts, face values and random rewards are fixed for the examples. No screenshot alone proves an invisible event or a server decision.

<a id="ri-001"></a>
## 1. Should a bonus die won on gem six expire before anyone can use it?

**Dillon’s ruling.** The sixth gem is Damage, Heal or Wager. Generic, Random and Counter awards appear during the first five gems, while their winners still have time to use them. Unspent grants expire at round end.

The [round-order test](tests/engine.test.ts) checks all 720 permutations of the six rewards. Each legal order has the same chance and ends with Damage, Heal or Wager. An older solo save can retain a final grant in its already drawn order and the die still expires at the reset. See [the final Damage example](#ri-014) for the sixth-gem settlement.

<a id="ri-002"></a>
## 2. Should a Campaign player lose a sixth-gem prize before they can use it?

**Dillon’s ruling.** Unspent items stay with the duelist across rounds and opponents, including a sixth-gem prize and any remaining Charm charges. Equip up to two owned items before a new challenger. Unequipped copies remain in reserve, and spent items stay spent.

**Example.** In stage one, Renard has a Lucky Charm and one free item slot. On the sixth gem, Renard earns nine seconds, stakes the hit and rolls exactly 6 against target 6. Both fighters started at 100 HP. The prize is a Healing Potion.

| Before pressing Continue | Start of round two |
| --- | --- |
| <img src="docs/issues/campaign-prize.png" width="246" alt="Wager won, Healing Potion awarded and Corbeau falls from 100 to 79 HP"> | <img src="docs/issues/campaign-kit.png" width="246" alt="Round two with Corbeau at 79 HP and the Charm and Potion both equipped"> |
| The receipt says **Prize won · Healing Potion**. The Charm and Potion are visible underneath. | Both items are still equipped. Corbeau remains at 79 HP. |

The [browser tests](tests/rule-issues.spec.ts) verify both the same-opponent round reset and a knockout on the final wager. Reloading the knockout receipt resumes at Victory, with the Potion available alongside the Charm in the next challenger’s equipment picker.

<a id="ri-003"></a>
## 3. Should the guest win a private duel if both fighters are knocked out together?

**Dillon’s ruling.** When both private duelists remain at zero after revival, the match ends in a draw. Both can choose **Rematch** to start a fresh duel in the same room. The solo CPU still wins a simultaneous knockout.

**Example.** At 4 HP each, tie a gem 3 seconds to 3 with four neutral seconds. Both duelists take 4 damage. Without a Feather, both stay at zero. One Feather makes its owner the sole survivor at 10 HP. Two Feathers restore both players to 10 HP and combat continues. An unclaimed gem deals zero damage.

The [room tests](tests/rooms.test.ts) check the shared result and rematch consent. The [two-browser test](tests/private-draw.spec.ts) checks what both players see.

<a id="ri-004"></a>
## 4. Did the prototype ever deduct 30 HP before a Damage gem settled?

**Unverified.** A prototype animation writes 30 to a separate health field when a segment starts with an owner. The visible HP and ordinary payout use different state. A visual hit is insufficient evidence of a second deduction.

**Evidence needed.** Record the previous segment’s final HP, the first frame and last sample of the Damage gem, and both HP totals after the payout. [Prototype branch notes](docs/PARITY.md#suspicious-branches).

**Recommendation.** Keep Dillon’s answer to question 6. If a clip shows the old deduction, record it as a prototype difference pending separate confirmation.

<a id="ri-005"></a>
## 5. Could a Heal gem rescue a fighter already at zero without a Feather in the prototype?

**Dillon’s ruling.** A clear Heal gem still deals its ordinary hit and heals the claimant. If the hit reduces the opponent to zero, a Feather revives them at 10 HP. If they have no Feather, they recover to 2 HP and keep fighting. A tied Heal deals the usual 4 damage to both sides, with ordinary Feather and knockout rules.

The original prototype’s conditional Heal branch remains unverified. It appears to use a segment index from a different object. A recording that establishes the old behavior would show both inventories, the gem type, the lethal hit and the next available action. [Source comparison](docs/PARITY.md#suspicious-branches)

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

<img src="docs/issues/cpu-bust.png" width="246" alt="The rival rolled six and five against ten. The player needs an exact ten to steal.">

The claimant’s 6 and 5 stay visible during the steal. The new rolls start from zero. The 11 explains the bust and does not become a score to beat.

<a id="ri-009"></a>
## 9. Should an accepted Void be spent even if it cannot land before round end?

**Dillon’s ruling.** Void is spent when it lands and clears the table. Queueing it reserves the equipped copy until the throw lands or is cancelled. A full queue rejects the throw and leaves the item equipped.

| Time accepted | Scheduled landing | What happens |
| --- | --- | --- |
| 58.699 s | 59.999 s | Spends Void and clears both sides before the final control sample. |
| 58.700 s | 60.000 s | Sample and reset occur first. Void stays equipped. |
| 59.000 s | 60.300 s | The reset cancels the pending throw. Void stays equipped. |

<img src="docs/issues/late-void.png" width="238" alt="Void is in the queue beside the gem counter with under one second left">

The tiny die beside the gem counter marks the pending Void. The item is still equipped and the old Water die still counts. [One-millisecond engine cases](tests/battle-audit.test.ts) check the clear event. The [browser test](tests/rule-issues.spec.ts) checks the saved inventory after the reset. The [next-round tray](#ri-014) follows the final Damage hit.

With hints on, an available Void reads “Too late” if it would arrive at or after reset, including the time taken by earlier rolls. It can still enter the queue. The [Hard CPU tests](tests/strategy.test.ts) check that it saves Void at 58.700 seconds and can use it at 58.100 seconds to prevent a lethal reversal.

<a id="ri-010"></a>
## 10. Should a delayed private throw spend a die from the next round?

**Dillon’s ruling.** A delayed throw belongs to the round when it was entered. The [room client](src/network.ts) sends the match and round, and the [server](server/rooms.ts) advances the authoritative clock before comparing them. It publishes the current board when an action belonged to an earlier round.

The [loopback test](tests/rooms.test.ts) prepares a throw for the old round and delivers it at the reset. The previous gem settles and the round-two slot stays ready on both clients. The test controls delivery time.

<a id="ri-011"></a>
## 11. May Endless draw the same rival twice in a row?

**Dillon’s clarification.** Endless is a prototype for testing and tuning combat. It lets players keep fighting without repeatedly returning to the menus. The streak gives them a reason to try another duel while the larger game is in development. Dillon did not specify whether to prevent consecutive draws. This question can wait until rival variety matters to a playtest.

**Current implementation — Yes.** After the mirror victory, Renard can meet Corbeau in match five and immediately meet Corbeau again in match six. These are separate matches with fresh HP and a new equipment step. This is different from continuing another round against the same rival.

**Evidence.** [advanceCampaign](src/campaign.ts) excludes only the player. The [consecutive-rival test](tests/campaign.test.ts) draws opponent 1 twice for player 0.

**Option for review.** Keep independent draws for equal odds on each match. Excluding the last rival would improve variety, but would leave only two possible opponents after each win.

<a id="ri-012"></a>
## 12. Should resuming a solo duel restore an unread wager result and any pending round recap?

**Current answer — No.** To reproduce the behavior first recorded in build 131, claim gem six in round one, choose Safe Strike and reload while the result still says **Continue**. Select **Resume duel** and continue the saved match. Round two begins after the countdown. The result, recap and opportunity to change the tray have all been skipped. Staying on the original page and pressing **Continue** would have opened the recap.

**What persists.** In this example Corbeau takes 21 damage and remains at 79 HP. The strike is applied once. The [match controller](src/match.ts) saves the next round before displaying the result. The [snapshot](src/snapshot.ts) holds the resolved game. A Campaign or Endless victory resumes at Victory with the earned equipment available for the next duel. See [Campaign inventory](#ri-002).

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

<a id="ri-014"></a>
## 14. Does the sixth Damage gem deal its hit before the next round?

**Verified.** At 50.000 seconds, Renard queues Water and rolls 6. It lands at 51.300 seconds and earns the samples from 52 through 60. Corbeau earns none. The 9–0 Mythic claim produces `round(18 × 0.9 × 1.30) = 21` damage. At 60.000 seconds Corbeau drops from 100 to 79 HP, and round two starts with that HP.

| Final hit in the recap | Start of round two |
| --- | --- |
| <img src="docs/issues/final-hit.png" width="246" alt="Round recap says Gem 6 · You dealt 21 damage, with Corbeau at 79 HP"> | <img src="docs/issues/fresh-tray.png" width="246" alt="Round two opens with Corbeau at 79 HP and the original eight dice ready"> |

The recap names the damage that gem six actually dealt. The grade multiplier is part of every ordinary hit calculation. The gem shown at position six is its reward type. See the [damage table](RULES.md#claiming-gems) and the [boundary browser test](tests/rule-issues.spec.ts).

<a id="ri-015"></a>
## 15. Should Random include Generic and should Counter always prefer the safest counter to the largest group?

**Decision, 18 December 2026.** Keep current payouts. Apply the strategic discussion to CPU planning only. Random draws from the five elements. Counter samples one unspent elemental slot, so duplicates make an element more likely to be targeted. The fallback with no eligible slot is a random element.

**Example.** Against two Grass and three Electric, Counter can award Fire or Ground. Ground is vulnerable to Grass. Dillon described a variant that avoids that vulnerability. It is not in force. A CPU saving its last die for a grant must weigh this uncertainty before giving up a Heal. See [current awards](RULES.md#claiming-gems).

## Review procedure

For each release, compare the affected engine, server, controller, saves, tutorial and both rules documents. Re-run the boundary tests and refresh the [portrait evidence](docs/issues/) with `npm run build:docs`. Preserve each question number. Add the date and source of a ruling when confirmed. A passing test establishes what happens today. It cannot establish the designer’s intent. See the [capture instructions](README.md#refresh-the-illustrated-guide).

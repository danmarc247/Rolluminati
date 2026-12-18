# Resolved rules questions

*Portraits from build 264 · Firefox · 390 × 844* <!-- portraits -->

[Current rules](RULES.md) · [Player guide](README.md) · [Agent handover](AGENT_HANDOVER.md) · [Prototype comparison](docs/PARITY.md) · [Open questions for Dillon](RULE_ISSUES.md)

Dillon’s rulings govern the rebuild. Question 14 records the verified sixth-gem payout. The [browser tests](tests/rule-issues.spec.ts) capture the illustrated examples with controlled saves.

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

[Return to the open questions](RULE_ISSUES.md) · [Read the current rules](RULES.md)

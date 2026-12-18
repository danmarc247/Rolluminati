# Rolluminati V1 rules

*Portraits from build 264 · Firefox · 390 × 844* <!-- portraits -->

[Open questions for Dillon](RULE_ISSUES.md) · [Resolved rules questions](RULE_RESOLVED.md) · [Agent handover](AGENT_HANDOVER.md) · [Illustrated setup guide](README.md)

Designer reference for the original game's shared combat and the Redux V1 adaptation. The shared engine governs solo and private tables. The controller handles setup, presentation, intermissions, campaign progression, and saves. See the [comparison for Dillon](docs/PARITY.md) for tested outcomes and open decisions. The [reference audit](docs/REFERENCE.md) covers the original's flow.

## The game in one minute

Dillon describes the strategy this way. “The underlying mechanic is about the expenditure of finite resources across time. The dice are temporary manifestations of influence, and the gems are crystallizations of that influence. This is the essence of Rolluminati.”

Both players start at 100 HP. Take the zone by beating the rival’s live pip total. Hold it for more seconds than your rival to win the gem. A larger lead in pips still earns only one second of control each second. More time in control means a stronger payout. Win by knockout, over as many rounds as it takes.

The empty zone is grey and the clock keeps running. The first landed die takes control, even on a 1. Your total is on the left and your rival’s on the right. The zone turns blue for you and orange-red for your rival. The zone glows more strongly for a larger proportional lead. Equal totals return it to grey. The seconds already banked stay with their respective players.

**When to hold.** Dillon’s advice is to budget eight dice across six gems. Check how long your opponent’s dice will stay in play before you spend another. Suppose their 5 is about to expire and your 2 will outlast it. You can let them take a second, then regain control without spending a die. If the gem is almost lost, accepting a small hit can leave you better equipped for the next one. Waiting simply lets the clock run.

## Start a duel

| Prepare your hand | Read the table |
| --- | --- |
| <img src="docs/screens/campaign.png" width="238" alt="Prepare your hand"> | <img src="docs/screens/table.png" width="238" alt="Read the table"> |
| Campaign opens first. Check the eight tray slots and stage items before you begin. | The upper dice belong to your rival. Yours land below the clock. Read the two pip totals beside the clock and the seconds beneath each name. |

**Play vs CPU** opens Campaign by default for a new game. Tap **Campaign** on the selection screen to open the game mode menu and choose **Exhibition** for a single custom duel. Resuming a save preserves its mode.

| Mode | Duelist and dice | Starting items |
| --- | --- | --- |
| Exhibition | Select either side independently from the four duelists. Both sides can choose the same duelist. Each duelist has an editable eight-die preset. The CPU opens with its own preset. It draws eight dice from the six die types for subsequent rounds and rematches. | Choose up to two items. The CPU defaults to its duelist’s two items. Mirror player, Random and Manual override that default. |
| Campaign | Select one duelist. The other three duelists appear in random order, followed by a mirror match. Each new challenger starts at 100 HP, as does the player. Set your first eight-die loadout, then keep or edit it between rounds. | The player begins the run with a Lucky Charm. Campaign rivals begin without items. Earn additional items through wagers and choose up to two owned items before each new duel. See [Campaign and Endless](#campaign-and-endless). |
| Private duel | Each human brings a duelist, eight dice, and their own loadout to a two-seat room. Each keeps their own choice, including when both choose the same animal. | Zero to two items per player. |

### Duelist presets

| Duelist | Eight starting dice in tray order | Starting items |
| --- | --- | --- |
| Renard | Water, Fire, Grass, Ground, Electric, Fire, Water, Grass | Lucky Charm, Healing Potion |
| Corbeau | Water, Electric, Generic, Water, Fire, Grass, Ground, Electric | Void Die, Revive Feather |
| Lièvre | Electric, Grass, Water, Electric, Ground, Fire, Grass, Electric | Revive Feather, Lucky Charm |
| Blaireau | Ground, Generic, Grass, Ground, Water, Generic, Fire, Electric | Healing Potion, Void Die |

Human presets are ready to play. The game saves each animal’s edited hand and item choices separately, including a deliberately empty inventory. **Reset tray** restores the selected animal’s eight starting dice. Both humans use their own presets in a private room. The Exhibition CPU uses its own equipment default even when it shares the player’s animal. **Mirror player** copies the player’s chosen items, **Random** draws two distinct items, and **Manual** lets you choose zero to two. Campaign and Endless use the run’s own inventory.

Selections can repeat an element. The original editor begins with zero counted dice before the first loadout. Clear empties the draft, Shuffle draws eight, and Confirm requires eight. All eight selected dice start ready each round. Tray dice have no combat value until a throw resolves. Each fight opens at 100 HP per side, with no board dice, a fresh six-gem order, and a countdown. The round counter starts at 1 for a new fight and continues across subsequent Endless opponents.

## Combat clock and dice

**Read the table.** Follow the brass arrow under each name. New dice join the right of their own row, wrapping to the next line when full. The small numbers count across **both** rows. For example, if you see #1 and #3 below and #2 above, #3 landed beside #2 in the shared order. Use the numbers to follow contact, even when the dice appear far apart.

**Time and supplies.** Both sides’ dice show their remaining seconds, rounded up. The tab turns red for the last two seconds. The narrow bar shows the time between whole seconds as it drains. Your items sit above your dice at the bottom left. On a portrait phone, swipe across the tray to see more dice. **Sort dice** brings unused dice to the front, grouped by element. In solo play it groups the CPU’s remaining dice in the same order so you can compare hands. Each throw leaves your other dice in place. During a live round, a bonus fills an empty starting slot when possible. A later bonus leaves the earlier one in place, even in a sorted hand. To regroup new dice, switch to **Original** and sort again. **Original** restores both orders. In solo play the upper right shows the CPU’s remaining dice, followed by its items. A die leaves that row as soon as the CPU commits it. Private hands stay hidden.

**Why a counter hint can disappear.** Suppose Fire would land at 12.0 seconds and the rival’s Grass expires at 12.6. The game scores the 12th second before Fire lands. Grass will be gone by the 13th, so the hint stops recommending Fire. You can still throw it. The hit will show up, and Fire’s own pips can still win the next second.

**When waiting wins the next second.** The rival has 6 + 1 against your 4. With hints on, the amber clock marks Grass #1. When its six pips leave the table, you’ll lead 4 to 1 without spending a die, provided nothing else lands. A die that expires exactly on a scoring second still counts for that second.

<img src="docs/screens/expiry-clock.png" width="238" alt="The rival’s first Grass die is about to expire, leaving the other Grass die worth one pip">

Each settled gem shows **You**, **CPU** (or **Rival**), **Tie**, or **–** for no control. The percentage under a won gem shows how long its winner led. A stolen wager changes who gets the item. The gem still records who controlled the segment.

- The combat clock runs for 60 seconds per round. Each of six gems occupies ten seconds of that clock. Countdown, solo pause, solo intermission, and a wager suspend combat time.
- Throwing spends a tray slot immediately. That slot stays spent for the rest of the round, even if the die expires, is knocked down to zero, is cleared by Void, or cannot land because the board is full. Grant gems create extra slots. No player can have more than eleven slots in a single round.
- Both players feed one shared FIFO and one resolution lane. The preparing entry counts toward the three-place queue. Once it reveals its face and begins the animation, it leaves the waiting queue and one more entry can join. During animation, up to three dice can wait behind the active roll. A standard entry prepares for 500 ms, then animates for 800 ms. The opening empty-board roll uses 150 ms and 500 ms within the first combat second. The face is drawn uniformly from 1–6 at reveal. The die enters the board in landing order after its animation, and only then do contact and pips apply.
- A die stays live for exactly 10 seconds of combat time from landing, unless removed earlier. A die landing at 0.65 seconds contributes at seconds 1 through 10 and expires at 10.65. The original sometimes counted an extra second. Dillon’s explicit ten-second rule takes precedence. The board holds up to ten dice combined. If a normal roll lands on a full board, it is discarded and its slot remains spent. Expiration leaves the remaining dice in order.
- Solo's numeric countdown accepts up to three reservations and begins resolving them when combat starts. No item or wager actions happen during countdown. Private rooms start accepting actions once the server starts combat.

### Contact

In **How to play → Counter an element**, tap any of the five rival elements to see which die counters it. Exploring the row spends no dice. **Throw Fire** returns to the worked example. The row shows the elemental advantage even when silver blocks contact.

| Counter a die | Swap order | Keep a die |
| --- | --- | --- |
| <img src="docs/screens/contact.png" width="238" alt="Counter a die"> | <img src="docs/screens/shield.png" width="238" alt="The silver 5 between Fire and Grass blocks the counter"> | <img src="docs/screens/wait.png" width="238" alt="Keep a die"> |
| Fire rolls 1. The rival’s Grass falls from 2 to 1. The silver Generic die stays at 5. | In lesson two, choose **Swap order** after the second Fire. The rival plays Generic last. Your Fire rolls 1 again, but Grass keeps both pips. | The rival’s 5 expires in one second. Your 2 lasts six. Waiting takes the lead once the 5 leaves. |

Fire has a ruby face and a flame. Ground has a brown face and two peaks. The symbols stay the same in daylight and at night.

| Night · Choose your dice | Day · Choose your dice |
| --- | --- |
| <img src="docs/screens/night-palette.png" width="238" alt="Night editor with ruby Fire and brown Ground"> | <img src="docs/screens/day-palette.png" width="238" alt="Day editor with the same flame and mountain symbols"> |

| Die | Beats | Is beaten by |
| --- | --- | --- |
| Water | Fire | Electric |
| Fire | Grass | Water |
| Grass | Ground | Fire |
| Ground | Electric | Grass |
| Electric | Water | Ground |
| Generic | — | — |

A landing die makes contact with the die beside it. Opposing dice at any adjacent boundary can apply one pip of damage in the direction of the matchup. The die that lands can therefore take the hit. An incoming die can also attack the enemy at the far end of a contiguous friendly chain of the same element. A different friendly element or Generic breaks the chain. Generic neither deals nor receives elemental damage.

**Reading the glow.** With hints on, the glow marks a settled die about to lose a pip. For a die still in flight, the message previews the hit and the red −1 appears on landing. Read the arrow from attacker to target. “Their Fire → your Grass −1” means your Grass loses one pip, even if it is still in the air.

**Matching dice.** If the same side has two dice of one element, match the number in the message to the badge on the die. The badges count dice in landing order across both sides. They update as older dice leave the zone.

<img src="docs/screens/counter-pair.png" width="260" alt="Their Ground #3 counters your Electric #4, reducing its value from six to five.">

Here the rival has two Ground dice. Only #3 touches your incoming Electric #4. The red −1 shows which die lost a pip. The 6→5 in the message is the change in its value.

**Dillon’s example.** With only Grass 1 in the zone, any opposing Fire roll removes it and takes control. Against Grass 2, Fire reduces it to 1. Fire 1 leaves the zone neutral, and Fire 2–6 takes it. Against Generic 2, Fire 1 loses the comparison and both dice retain their values. Void still clears Generic.

Resolve the incoming die's contact and chain reach before checking older adjacent pairs from left to right. A die knocked down to zero cannot attack during the remaining checks. Each attacker can damage the same target once. A second attacker can still take another pip from that target. A die with zero pips leaves the board and is already spent. Newly exposed pairs can make contact on a subsequent landing.

## Claiming gems

**Reading the timeline.** The pip totals tell you who controls the zone now. The labels on finished gems tell you who won earlier segments. If you win a wager gem and your opponent steals the item, the gem still counts as yours. See the [two illustrated recaps](#between-rounds) for the difference between tied and unclaimed gems.

On each whole combat second, add the current live pips separately for both sides. The higher score takes that sample. Equal pip scores leave the sample neutral. Ten samples make a gem. The last sample belongs to the ending gem. Redux samples the existing board before a die expires or lands at that same instant. An in-progress roll can therefore miss the gem it was intended to win.

The side with more samples wins. Purity is the number of winning samples divided by ten. Neutral seconds remain part of that denominator. A 6–2 split is 60% purity. Before resolution, the grade is Unrevealed. A 0–0 split is neutral and pays nothing. A positive equal split is Cracked with 50% purity, no claimant, and 4 damage to both sides, regardless of the gem type. A positive tie grants no dice, healing, or wager.

| Winning samples | Grade | Grade score | Multiplier | Ordinary damage | Healing on a Heal gem |
| ---: | --- | ---: | ---: | ---: | ---: |
| 0, neither side earned a sample | Contested | 1 | 0 | 0 | 0 |
| 1 | Cracked | 2 | 0.90 | 2 | 1 |
| 2 | Cracked | 2 | 0.90 | 3 | 2 |
| 3 | Cracked | 2 | 0.90 | 5 | 3 |
| 4 | Cracked | 2 | 0.90 | 6 | 4 |
| 5 | Cracked | 2 | 0.90 | 8 | 5 |
| 6 | Refined | 3 | 1.05 | 11 | 8 |
| 7 | Flawless | 4 | 1.15 | 14 | 10 |
| 8 | Flawless | 4 | 1.15 | 17 | 11 |
| 9 | Mythic | 5 | 1.30 | 21 | 14 |
| 10 | Mythic | 5 | 1.30 | 23 | 16 |

Dillon confirmed that the clock credits control each second and HP changes when the gem resolves. Ordinary hits lock in after the tenth sample. Wager hits wait for the outcome. Damage cannot reduce HP below zero. Ordinary damage rounds `18 × purity × multiplier` to the nearest integer. The Heal claimant recovers `12 × purity × multiplier`, rounded to the nearest integer and capped at 100 HP. Each round draws an order containing one of each gem below. Gem six is always Damage, Heal or Wager so grant dice can be used in the round that awards them.

| Gem | Clear claimant's payout |
| --- | --- |
| Damage | Apply ordinary damage to the opponent at the ten-second boundary. |
| Heal | Apply ordinary damage to the opponent and heal the claimant. If the hit reduces the opponent to zero, their Feather revives them at 10 HP. If they have no Feather, they recover to 2 HP and combat continues. |
| Generic grant | Apply ordinary damage and append one Generic die to the claimant's available tray. |
| Random grant | Apply ordinary damage and append one random non-Generic elemental die. |
| Counter grant | Apply ordinary damage. Draw from the opponent's unspent elemental dice and append an element that beats the sampled die. If the eligible tray is empty, append a random elemental die. |
| Wager | Offer a guaranteed normal hit or an item wager. An exact claimant roll adds the offered item to the normal hit if there is room. |

For a clear claimant, the initial roll on a granted die is fresh, just like any other legal throw. Any unspent granted dice disappear when the next round starts. An older solo save can retain a final grant in its already drawn gem order.

## Wager

[See what happens after a bust](RULE_RESOLVED.md#ri-007) · [Check a failed steal](RULE_RESOLVED.md#ri-008) · [Compare Hold with rolling again](RULE_ISSUES.md#ri-013)

<img src="docs/issues/hold-five.png" width="238" alt="A roll of 2 followed by 3 leaves one roll to reach 6">

**One short of the target.** With 5 bankable points and a target of 6, holding lets the rival try for exactly 6. Rolling a 1 wins immediately. Any higher face busts and gives the rival the same exact-six attempt. With hints enabled, the message explains this choice above Roll and Hold. See [question 13](RULE_ISSUES.md#ri-013) for the full odds comparison.

| Steal after a bust | Preview a Potion | Use a Potion |
| --- | --- | --- |
| <img src="docs/screens/steal.png" width="238" alt="Steal after a bust"> | <img src="docs/screens/potion.png" width="238" alt="At 70 HP the Potion previews a gain of 20 HP"> | <img src="docs/screens/items.png" width="238" alt="Use a Potion"> |
| The raven went over 10. Only an exact 10 wins the item in this example. The extra rolls do not spend tray dice. | The Potion shows the HP you’ll recover before you tap. At 96 HP it adds only 4. | In practice, 70 HP becomes 90 HP. The empty slot can now accept a prize. After the exercise, Read the rules opens the full player guide. |

Dillon confirmed item-only wagers. The outcome can award one item from the regular inventory. Safe Strike or an exact claimant roll can also deal the ordinary hit for the gem. Wagering never adds a damage multiplier or sends a hit back at the claimant.

The target is a uniformly drawn integer from 6–16. An independent draw selects Healing Potion, Revive Feather, Lucky Charm or Void Die with equal odds. Combat time, expiry and pending combat rolls freeze during the offer and both turns. Human turns have no time limit. The gem claimant chooses before either side can roll. Each attempt starts at zero and allows up to three six-sided rolls.

| State or action | Resolution |
| --- | --- |
| Safe Strike (pass) | Deal the ordinary grade and purity damage to the opponent without awarding an item. This may knock them out or trigger a Feather. |
| Claimant hits target exactly | Deal the ordinary hit and award the displayed item if the claimant has a free slot. The wager ends immediately. |
| Claimant exceeds target | No HP penalty. The opponent gets a fresh steal attempt and must match the target exactly. |
| Claimant Holds or runs out of rolls below target | Bank the claimant's total. The opponent gets a fresh steal attempt and must strictly beat that total without exceeding the target. An exact target qualifies. |
| Stealer meets the applicable condition | End the wager immediately. Award the item to the stealer if they have a free slot. Neither side takes damage. |
| Stealer exceeds the target or uses all three rolls without qualifying | End the wager without changing either inventory or either HP total. |

The claimant can choose Hold after the first or second roll below target. A third roll below target automatically banks the total and starts the steal attempt. The stealer can only roll. Lucky Charm affects combat dice. Default duelist kits fill both item slots. A player using that kit has room for a wager prize only after consuming an item. If the inventory is full when the prize is awarded, the item is left behind and the rest of the outcome still applies. Solo applies the result, then holds the visible scene and pending combat until Continue. A private room advances automatically after resolution. Play then proceeds to the next gem, the next round, or the knockout result as appropriate.

At seven seconds of control the ordinary hit is 14 HP. Suppose the target is 9. A Safe Strike deals 14 HP with no item. A claimant who rolls 4 and 5 deals 14 HP and wins the item if they have space. If the claimant Holds at 6, the stealer wins the item with 7, 8 or 9. A tie at 6 on the third roll fails. If the claimant rolls 6 and 5, the stealer must match 9 exactly. A final total of 8 or an overshoot gives neither duelist anything.

## Items and knockout

| Item | Rule |
| --- | --- |
| Healing Potion | Use in combat to restore up to 20 HP. Using it at 100 HP does nothing and keeps the item. |
| Revive Feather | Acts automatically after damage would leave the owner at zero. Consume one Feather and restore 10 HP. |
| Lucky Charm | Arm one equipped Charm. A fresh Charm has three charges. Each non-Void combat reveal consumes a charge, even on a face of 3 or higher. The Charm raises faces 1 and 2 to 3 and stays equipped until its last charge. At the round boundary, it disarms and retains its unused charges. |
| Void Die | Reserves the item and takes a position in the shared queue. It spends the item when it lands, clears all live dice and preserves later queue entries and spent tray slots. A rejected or cancelled throw leaves the item equipped. A Void due exactly at the round reset is cancelled. With hints on, “Too late” warns when the throw would miss the round. |

After a payout, check both sides for Feather revival before ending the match. A lethal hit from a clear Heal gem also leaves the opponent at 2 HP if no Feather revives them. A tied Heal still deals 4 HP to each side and follows the ordinary knockout rules. If only one duelist survives, they win. If both remain at zero in solo play, the CPU wins. In a private room both players see a draw, with no win or loss recorded. They can start a fresh private duel in the same room if both choose **Rematch**.

## Between rounds

Each bar under a gem represents ten seconds. Your time fills from the left, your rival’s from the right. The dark gap shows how long neither player controlled the zone. A 4–4 tie costs both duelists 4 HP. A 0–0 gem costs neither player anything.

<img src="docs/screens/recap-night.png" width="238" alt="Night recap with two player claims, one CPU claim, two ties and one unclaimed gem"> <img src="docs/screens/recap-day.png" width="238" alt="The same six gem results after switching to day">

Each column gives the reward, the claimant and the seconds controlled by each side, with your seconds first. **4–4** is a tie. **0–0** is unclaimed. Neither counts toward the claim totals. A wager steal leaves the original claim intact. The recap identifies a hit on gem six by the damage it actually dealt. The knockout screen shows only the gems that resolved in the final round. See [the final Damage example](RULE_RESOLVED.md#ri-014).

The solo recap remains available if you cancel the dice editor. Saving at this point resumes at the next round. Private duels continue automatically.

A round ends after all six gems and any final wager resolve, or sooner on knockout. An empty table and empty trays alone do not end a round. A normal reset clears active dice, outstanding rolls, spent markers, and granted dice. It disarms the active Charm, replenishes the eight starting dice, and shuffles six new gems.

In solo, **Continue with Dice** keeps the saved eight. **Select New Dice** opens the editor with the previous selection and requires eight at confirmation. Both paths give the CPU a new random eight and begin a fresh countdown. HP, equipped items and remaining Charm charges carry across rounds against the same rival. A sixth-gem wager prize is part of that inventory. Automatic private-room advancement keeps both humans' configured trays and carried inventory.

## Campaign and Endless

| Stage | Rival |
| ---: | --- |
| 1 | First of the three other duelists in a shuffled order |
| 2 | Second of those duelists |
| 3 | Third of those duelists |
| 4 | Mirror of the selected duelist |

**Campaign progression in Redux.** A round lasts six gems. A stage lasts until a knockout, even if it takes multiple rounds. Staying alive through the sixth gem adds no points on its own. Each win banks the HP you have left once. For example, 72 HP and 49 HP on successive wins produce 121 points. **Next challenger** keeps your chosen tray. **Select new dice** lets you revise it. **Restart campaign** after a loss starts over at stage 1 with zero points.

The first Campaign duel supplies one Lucky Charm. Unused items and partial Charm charges travel with your duelist. Before each new challenger, equip up to two items from the ones you still own. Unequipped copies stay in reserve for later challengers. A prize requires a free equipped slot when the wager pays out, even when your run has a reserve. Spent items stay spent. Each Campaign challenger begins with empty equipment and can earn items through wagers. Both duelists start at 100 HP and the round counter resets to 1. A saved victory can resume at the result and continue into the next fight with your inventory intact. See [RI-002](RULE_RESOLVED.md#ri-002).

Dillon designed Endless as a way to playtest combat repeatedly without returning to the main menu. The streak counts successive wins. [Question 11](RULE_ISSUES.md#ri-011) explains the purpose of the prototype and the current rival draw.

**Begin Endless** lets you equip up to two owned items after the mirror victory. The same reserve follows you between Endless opponents. A partially used Lucky Charm keeps its charges and starts the next duel disarmed. The first Endless duel begins in round 1 with the score earned across all four Campaign wins. Each later opponent starts one round beyond the last victory. HP resets to 100 for both sides on each new duel.

Endless samples a non-mirror opponent independently for each match, allowing consecutive encounters with the same rival. Every new Endless opponent starts with two distinct items drawn from the four-item catalog. An Endless win increments the streak. An Endless loss opens the score form, which rejects a blank or whitespace-only name and displays saved names as literal text.

The original campaign score is the sum of the player's remaining HP across victorious Campaign and Endless matches. A loss contributes zero. The post-Endless-loss flow offers the local leaderboard. It stores a player-entered name of up to 20 characters, score, and metadata on that browser and retains the 100 highest entries. Redux also keeps its leaderboard on the current device. Open it from the Game mode menu, or after saving an Endless score.

## CPU and online authority

| CPU level | Approach |
| --- | --- |
| Easy | Random available dice, simpler reactions, and a conservative offer or hold policy. |
| Normal | Can reserve a Generic opener at countdown 1 or in response to a player reservation. Forecasts landings, expiry and control before committing, limits early spending, and reserves dice for later gems. It waits 3 seconds on a wager offer and 800 ms per roll decision. |
| Hard | Reacts rapidly, considers queue position, live and future pressure, counter availability, control already secured, item timing, and how much of its finite tray remains. Checks whether a lead will expire between landing and the next scoring second. It gives priority to counters that still affect that second. It also avoids exposing a new die to a hit even if the attacker will expire before scoring. With no dice left, it can use Void to avert a lethal reversal even when the deficit is only one pip. On a lost gem, it compares all six faces when one more second of rival control would turn a survivable hit into a knockout. It can choose Void if a weak throw would be fatal. Compares Safe Strike with the expected value of a wager and evaluates all six next-roll outcomes before deciding whether to Hold. The calculation accounts for item room and each steal condition. Normal also uses expected value for Hold. |

All three levels commit through the same actions as a human. They use the actual six-sided roll distribution and can lose. The repeatable baseline tests ran 120 duels per condition. A casual policy won 90 against Easy, 9 against Normal, and 4 against Hard. A policy that forecasts queued throws and expiry and avoids unfavorable elemental matchups won 45 against Hard. Every run reached a knockout.

A private duel uses a case-insensitive six-character room code on one server, one host and one guest. The server validates both loadouts, starts with a three-second countdown, owns the clock, RNG, action ordering, and outcome, and publishes shared state at 50 ms intervals. It uses the connection's assigned side and applies actions only to the match and round in which they were entered. A throw that reaches the server after the round changes leaves the next tray untouched. The clock stays live while a player opens a leave dialog. A disconnect ends the room for both players. Waiting rooms expire in 15 minutes, active rooms after an hour, and finished rooms after two minutes. Online games use the same finite trays, gem grade math, and wagers as solo. See [Private multiplayer](docs/MULTIPLAYER.md) for hosting.

## Deliberate reference differences

| Topic | Observed original | Redux V1 |
| --- | --- | --- |
| Starter hand and equipment | The first selector begins with zero counted dice, requiring a full selection or Shuffle. | Each duelist has its own ready eight and two starting items. Human edits persist per animal. Exhibition CPU uses its own opening preset and draws fresh dice for subsequent rounds and rematches. |
| Damage gem resolution | An early pulse writes to separate fields from the actual HP display. A second real hit has not been demonstrated. | Resolve once at the standard sample boundary and use grade damage. |
| Die lifetime | A counter at zero can still score one tick before removal. | Exactly ten seconds, per Dillon. A fractional landing cannot score an eleventh tick. |
| Countdown and queue | CPU reservations can bypass the human waiting limit. The item handlers have no countdown guard. | Both sides obey a single three-place queue. Solo countdown accepts only dice reservations. |
| Simultaneous tick and landing | A global tick samples the existing board before aging its dice. Roll landing uses a separate animation callback. | At a simultaneous tick and landing, sample and expire first, then land the incoming die. |
| Void clearing | Queues a special die, stages approximately one second of dissolution, and can consume the item on queue-full or discard it on full-board placement. | Spend the item at landing, clear even a full board and keep later queue entries. A cancelled Void stays equipped. |
| Campaign gear | Stage items are Charm, Potion, Feather and Void. Intermissions can replace carried equipment. | Start with a Charm and keep unused items, including wager prizes, throughout Campaign and Endless. Equip up to two owned copies per duel. |
| Wager safe path | Copy offers a guaranteed strike, but the result handler applies no damage. | Follow Dillon’s ruling. Safe Strike deals the normal hit without an item. |
| Wager bust and steals | The claimant bust ends the attempt with a 6 HP penalty. A failed steal after a bank pays the claimant, and a successful steal only denies payment. | A bust opens an exact-target item steal without HP loss. A banked total opens a steal that must beat the bank. A successful thief gets the item if there is room. A failed steal pays neither duelist. |
| CPU policy | One behavior set with reactive throw timing, selective preparation during countdown, and situational item decisions. | Normal follows the observed countdown, reaction and wager cadence. Normal uses Potion at 23 HP or below, or at 50 HP or below outside the Heal gem. Easy and Hard keep their custom strategies. |
| Online | Exhibition flow is local human versus CPU. | Server-authoritative private two-human room with synchronized engine, same configured trays every round, and explicit room lifetime. |

The rules and parity tests cover finite inventory and queue timing, all attainable control splits, all adjacent elemental pairings, knockouts, all wager branches, and an independently adjudicated room. The original trace is summarized in the [reference notes](docs/REFERENCE.md).

Refresh these examples with the [illustrated documentation build](README.md#refresh-the-illustrated-guide).

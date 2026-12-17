# Rolluminati reference review

Exhibition play confirmed the original's character selection, item loadouts, and eight-die setup. The gameplay rules below come from tracing the public browser bundle. Campaign completion and leaderboard behavior were outside the playthrough.

| Mechanic | Original | Redux |
| --- | --- | --- |
| Dice economy | Eight starting dice, with five elemental types and a neutral Generic option. Queueing spends the die from the tray. Three gem types can grant another die. | Eight elemental slots per side. A slot becomes available when its die leaves the board after ten seconds. |
| Throw timing | One shared roll resolves at a time. The queue accepts up to three entries. A normal entry has a 500 ms delay and an 800 ms roll animation, with a shorter round opener. Normal dice enter with a ten-second board timer. | Legal throws resolve immediately. Each die's exact expiry is tracked on the game clock. |
| Elemental tactics | Water beats Fire, then Fire beats Grass, Grass beats Ground, Ground beats Electric, and Electric beats Water. Contact uses board order. Adjacent opposing dice can lose a pip based on the matchup, and a same-element friendly chain can extend pressure to the opponent at its edge. Generic dice are immune to elemental hits and can interrupt contact. | The same five-element cycle applies a one-pip penalty to the latest active opposing die when the incoming element beats it. |
| Gem control | Six ten-second segments in a 60-second round. The higher live pip total earns each one-second control sample. Purity and grade influence payout. A tied segment with control earned on both sides damages both players. | Six ten-second segments, with control tracked in milliseconds between actions and expiry boundaries. Damage scales with the winner's time in control. A tie yields no damage. |
| Gem mix | The default generator shuffles one each of heal, damage, Generic-die grant, random-die grant, counter-die grant, and wager. Winning a grant builds the next board as well as affecting HP. The counter reward can draw its matchup from a die still in the opponent's tray. | Each gem is independently drawn from a weighted pool of strike, heal, double damage, and wager. |
| Items | A two-slot inventory can hold a Healing Potion, a Revive Feather, a Lucky Charm that can raise low rolls, or a Void Die that clears the board. Exhibition lets the player configure loadouts before the fight. | Both sides can equip the same four items in a two-slot inventory. Items can also be won in wagers. |
| Wager | The segment winner is offered a safe outcome or a gamble for the segment payout and an item. The target ranges from 6 to 16. The winner has up to three rolls, busts above the target, and wins outright on an exact hit. Holding below target opens a three-roll steal attempt. A steal denies the payout, a winner bust costs 6 HP, and a successful wager damages the loser and can award the item. The safe option's UI promises damage, but the inspected result handler closes that outcome without applying damage. | The segment deals its base damage before the wager. Each attempt gets eight seconds and up to three rolls toward a target of 6–16. A legal total can bank proportional damage or one item. A bust gives the opponent a turn. |
| CPU | Reads board position, expiring pips, tray depth, segment value, health, and items. It can wait out a temporary lead, protect a front with Generic dice, or spend to contest a crucial segment. | Three difficulty settings vary reaction speed and wager risk. Normal and Hard look for elemental counters and consider imminent expiry before spending another die. The CPU can use its items in combat. |

The bundle also includes campaign, endless, and leaderboard flows. The original's setup gives the player a plan to take into a fight through the combination of tray composition and item selection.

## What makes the original work

- **Timing turns luck into a decision.** A die roll supplies the value, but the player decides whether its brief life should secure control now or carry into the next gem. The rolling queue makes a last-second throw a commitment with a visible delay.
- **A pip can change the whole board.** One point of contact damage matters when totals are close. Visible order makes a chain or a neutral buffer readable, and there is a reason to consider which die to throw next even with a strong current lead.
- **A gem can change what the next gem is worth.** With finite dice, a grant can replenish a depleted tray. This gives both players a reason to contest a grant even if its immediate HP swing would be small.
- **The wager gives the trailing player a way back into the exchange.** The owner can stop short of the target, but a soft hold gives the opponent a reachable total to beat. The interaction works because both players can see the target, the banked total, and the stakes.

## Lessons for Redux

Rechargeable slots keep both players supplied through long online matches, and the immediate throw makes legal actions easy to synchronize. Those choices shift the strategic weight toward expiry timing and away from conserving a finite hand. A shared roll queue would restore commitment to late throws, while a guaranteed mix of gem types would give both players an identical long-range plan to read from the arena.

If the CPU needs more depth, projected pip totals at the next expiry are a useful first input. A lead that disappears in a second calls for a different reaction from a lead that can last to the gem boundary. For wagers, state the actual payout and bust consequence before the first roll, and exercise each outcome against the HP and inventory rules.

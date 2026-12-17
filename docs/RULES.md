# Rolluminati rules

Choose eight tray dice from water, fire, grass, ground, and electric. Duplicates are allowed. Each player starts with 100 HP and can throw any ready die during combat. Each throw rolls a fresh value from 1 to 6. The die contributes its current value for 10 seconds, then its slot is ready again.

Water counters fire, fire counters grass, grass counters ground, ground counters electric, and electric counters water. When you throw a die, check its element against the opponent's most recently thrown active die. A counter lowers that die's value by one, to a minimum of zero. You can counter the same die more than once.

## Claiming gems

A round has six gems, one per ten seconds of combat. The sum of your active dice determines your score. Whenever your score is higher, you accumulate control time for the current gem. Neither player accumulates time while scores are tied. At the end of ten seconds, the player with more control time claims the gem. A tie in accumulated control awards neither player the gem.

The gem deals up to 14 damage, proportional to the fraction of its ten seconds controlled by the winner and rounded to the nearest whole point. For example, six seconds of control gives 8 base damage. Each gem has a randomly chosen reward shown before it is claimed.

| Reward | Effect |
| --- | --- |
| Strike | Deals base damage. |
| Heal | Deals base damage and restores the same amount of HP to the claimant, up to 100 HP. |
| Double | Deals twice the base damage. |
| Wager | Deals base damage and opens a push-your-luck wager if both players are still standing. |

The next round begins after the sixth gem and any wager it opens. HP, items, and the remaining lifespan of active dice carry over. A player reaching zero HP loses unless a Revive Feather is available.

## Items

You can equip up to two items before a duel. An item occupies one inventory slot until used. Use items during combat.

| Item | Effect |
| --- | --- |
| Healing Potion | Restores up to 20 HP. You can save it at full health. |
| Revive Feather | Consumes itself automatically at zero HP and restores you to 10 HP. |
| Lucky Charm | Raises a roll of 1 or 2 to 3 on each of your next three combat throws. Use another charm after the first one's charges expire. |
| Void Die | Clears both players' active dice and frees their slots. |

## Wager

Combat time and active dice pause during a wager. The gem claimant has eight seconds to roll up to three six-sided dice toward the displayed target of 6–16. You can hold after any legal roll. An exact hit, the third legal roll, or the timer expiring banks the current total automatically. A total of zero earns nothing.

Going over the target busts the wager and hands the opponent a fresh total and eight seconds to steal the prize. If the opponent also busts, the wager ends without a prize.

A damage prize hits the other player for up to 22 HP, proportional to the fraction of the target reached and rounded to the nearest whole point. An item prize adds one copy of the displayed item when you bank a positive total and have a free inventory slot.

## CPU difficulty

- **Easy** waits longer between throws and picks from ready dice without planning a counter.
- **Normal** looks for a counter and checks whether its current lead will survive upcoming expirations.
- **Hard** reacts quickly and plans against the visible pip totals, upcoming expirations, ready tray slots, and time remaining on the gem. It keeps a die in reserve when the lead is stable and gives up a gem it can no longer win so it can contest the next one. For damage wagers it compares banking a safe total with the six possible outcomes of another roll, including the risk of a steal. It uses the same legal actions and six-sided rolls as the player.

In 40 seeded exhibitions per setting, a baseline player who acted at most once every 1.1 seconds and threw without selecting counters won 40 on Easy, 11 on Normal, and zero on Hard. A faster baseline that deliberately selected counters won 15 of 40 on Hard. Each test match ended by knockout. Both test players used the standard tray and the same starting items as the CPU. These are deterministic checks of the game rules and difficulty curve. Human results will vary.

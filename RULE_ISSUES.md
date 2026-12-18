# Open questions for Dillon

*Portraits from build 264 · Firefox · 390 × 844* <!-- portraits -->

[Current rules](RULES.md) · [Player guide](README.md) · [Agent handover](AGENT_HANDOVER.md) · [Prototype comparison](docs/PARITY.md) · [Resolved rules questions](RULE_RESOLVED.md)

Questions 11–13 are open for review. Question 4 needs prototype evidence. The [browser tests](tests/rule-issues.spec.ts) capture the illustrated examples with controlled saves.

<a id="ri-004"></a>
## 4. Did the prototype ever deduct 30 HP before a Damage gem settled?

**Unverified.** A prototype animation writes 30 to a separate health field when a segment starts with an owner. The visible HP and ordinary payout use different state. A visual hit is insufficient evidence of a second deduction.

**Evidence needed.** Record the previous segment’s final HP, the first frame and last sample of the Damage gem, and both HP totals after the payout. [Prototype branch notes](docs/PARITY.md#suspicious-branches).

**Recommendation.** Keep [Dillon’s answer to question 6](RULE_RESOLVED.md#ri-006). If a clip shows the old deduction, record it as a prototype difference pending separate confirmation.

<a id="ri-011"></a>
## 11. May Endless draw the same rival twice in a row?

**Dillon’s clarification.** Endless is a prototype for testing and tuning combat. It lets players keep fighting without repeatedly returning to the menus. The streak gives them a reason to try another duel while the larger game is in development. Dillon did not specify whether to prevent consecutive draws. This question can wait until rival variety matters to a playtest.

**Current implementation — Yes.** After the mirror victory, Renard can meet Corbeau in match five and immediately meet Corbeau again in match six. These are separate matches with fresh HP and a new equipment step. This is different from continuing another round against the same rival.

**Evidence.** [advanceCampaign](src/campaign.ts) excludes only the player. The [consecutive-rival test](tests/campaign.test.ts) draws opponent 1 twice for player 0.

**Option for review.** Keep independent draws for equal odds on each match. Excluding the last rival would improve variety, but would leave only two possible opponents after each win.

<a id="ri-012"></a>
## 12. Should resuming a solo duel restore an unread wager result and any pending round recap?

**Current answer — No.** To reproduce the behavior first recorded in build 131, claim gem six in round one, choose Safe Strike and reload while the result still says **Continue**. Select **Resume duel** and continue the saved match. Round two begins after the countdown. The result, recap and opportunity to change the tray have all been skipped. Staying on the original page and pressing **Continue** would have opened the recap.

**What persists.** In this example Corbeau takes 21 damage and remains at 79 HP. The strike is applied once. The [match controller](src/match.ts) saves the next round before displaying the result. The [snapshot](src/snapshot.ts) holds the resolved game. A Campaign or Endless victory resumes at Victory with the earned equipment available for the next duel. See [Campaign inventory](RULE_RESOLVED.md#ri-002).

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

For each release, compare the affected engine, server, controller, saves, tutorial and the rules and both question registers. Re-run the boundary tests and refresh the [portrait evidence](docs/issues/) with `npm run build:docs`. Preserve each question number. Add the date and source of a ruling when confirmed. A passing test establishes what happens today. It cannot establish the designer’s intent. See the [capture instructions](README.md#refresh-the-illustrated-guide).

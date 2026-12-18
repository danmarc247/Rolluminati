# Rolluminati

*Portraits from build 237 · Firefox · 390 × 844* <!-- portraits -->

**[Read the rules](RULES.md)** · [Questions for Dillon](RULE_ISSUES.md) · [Quick start](#run-locally) · [Technical overview](#where-a-throw-happens) · [Testing](#verify-changes)

Rolluminati is a real-time elemental dice duel set in a Parisian salon. Begin a four-duel Campaign, pick a rival for a single Exhibition, or share a room code with a friend. The rebuild is designed for portrait phones first, with Firefox as the primary browser target and landscape and desktop layouts also supported.

[Play the solo edition](https://danmarc247.github.io/Rolluminati/) · [Comparison with the published prototype](docs/PARITY.md) · [Sharing and metadata](docs/SHARING.md)

The GitHub Pages edition includes Exhibition, Campaign, Endless and the rulebook. For private rooms, both players need the same running game server.

<img src="docs/screens/night.png" width="238" alt="Night home screen with the fox and raven"> <img src="docs/screens/day.png" width="238" alt="Daylight home screen with the same controls">

Both covers lead to the same game. Choose **Play vs CPU** to start a Campaign. The sun or moon switches the illustration and score. The cog opens Settings.

### Reading the table

| Practice a throw | Group your dice |
| --- | --- |
| <img src="docs/screens/practice.png" width="238" alt="Opening practice lesson with the dice tray"> | <img src="docs/screens/sorted.png" width="238" alt="Sorted combat tray with Original available to restore the previous order"> |

**Find a die.** Start with **How to play** to try a throw. On a phone, swipe across the practice tray to reveal more dice. The brass rail shows where you are. With hints on, a bright arrow marks an offscreen bonus die. Swipe until the arrow dims to see the die.

**Mouse and keyboard.** Drag the row with your mouse. With a die focused, use ← or → to move between available dice, Home or End to jump, and Enter or Space to throw. During combat, focus moves to the next available die on the right, or back to the left when none remain on the right.

**Plan a counter.** In a solo duel, look at the upper right for the CPU’s remaining dice. Your usable items sit above your tray. **Sort dice** groups both visible hands by element and puts your spent dice last. Tap **Original** to restore the order. The order in which dice landed still determines contact. See the [numbered counter example](RULES.md#contact) for a close look.

**Who won the last gem?** Read the label on the settled gem. Health can be misleading because a gem can heal or award a die. The [round recap](RULES.md#between-rounds) shows who controlled each segment and for how long.

[Refresh all three illustrated guides](#refresh-the-illustrated-guide) with `npm run build:docs`.

## Run locally

Use Node.js 22.12 or newer, or Node.js 20.19 or newer from the Node 20 series. Install the locked dependencies and start Vite.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. The development server also hosts private rooms. To open it from a phone on your local network, run `npm run dev -- --host` and open the network URL Vite prints.

### Check the production build

Run these commands from the repository root. The build checks TypeScript before Vite writes the browser files to `dist/`. The artwork and audio in `public/` are ready to use.

```sh
npm run build
npm start
```

Open [localhost on port 4173](http://localhost:4173/). The [Node server](server/start.ts) listens on all interfaces by default. Set `HOST` or `PORT` to change the address. Keep the development dependencies installed because `npm start` uses `tsx` to run the server.

1. Start an Exhibition, throw a die, then choose **Save & exit**. Reload the page and continue the duel to check local storage.
2. Open the same URL in a second browser window. Create a private duel in one window and join with the code in the other. After the countdown, throw a die and check that both boards show the same face.
3. Leave the room and check that both live views close. See [Verify changes](#verify-changes) for automated checks.

### Where a throw happens

Both modes use [the same rules](src/engine.ts). The location of the match clock determines where a throw gets validated and rolled.

```mermaid
flowchart TD
    Input[Tray button] --> Mode{Match type}
    Mode -->|Solo| Local[Browser engine]
    CPU[CPU choice] --> Local
    Local --> Board[Local board]
    Local --> Save[Browser storage]
    Mode -->|Private| Client[Room client]
    Client -->|WebSocket action| Server[Node room engine]
    Server -->|State snapshot| Both[Both boards]
```

In solo play, [the match controller](src/match.ts) advances the clock and pauses when the tab is hidden. In private play, [the room server](server/rooms.ts) assigns each connection a side and keeps time for both players. [The client](src/network.ts) waits for the server’s result before showing the roll. See [Architecture](docs/ARCHITECTURE.md) for timing, saves and rendering.

### Inspect a running game

| Home Settings | During a solo duel |
| --- | --- |
| <img src="docs/screens/settings.png" width="238" alt="Home Settings with the build number and Read the rules"> | <img src="docs/screens/paused.png" width="238" alt="In-game Settings above a paused solo duel"> |
| Check the build above Settings before reporting a bug. The music control shows the current piece. | Open **Menu → Settings → Read the rules**. Return to Settings, then choose **Done** and **Resume**. Private rooms keep running while you read. |

The browser loads [the player chapters](#player-rulebook) from this README at build time. [The reader](src/rulebook.ts) extracts only the section between the rulebook comments. Keep diagrams and screenshots outside those comments. [RULES.md](RULES.md) gives the full designer reference, including timing boundaries, ties and failed steals.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| The built game still shows an old change | Run `npm run build` again. `npm start` serves the existing `dist/` directory. |
| A solo save disappears after switching servers | Return to the original browser profile, scheme, host and port. Vite development and the built game typically use different ports. |
| The game loads but a room cannot connect | Use Vite development, Vite preview or the Node server. Static hosting supports solo play only. Behind a proxy, preserve the public Host header and forward WebSocket upgrades at `/rolluminati-room`. |
| A room code stops working after a restart | Rooms live in memory. Create a new room and route both players to the same Node process. See [Multiplayer setup and deployment](docs/MULTIPLAYER.md). |

## Play a duel

- **How to play** opens six interactive lessons. Choose **Read the rules** after the last exercise or open **Settings → Read the rules** at home or during a duel. Solo play stays paused while you read. Private duels continue in real time.
- **Play vs CPU** starts in Campaign. Choose a duelist, difficulty and eight dice. Open **Stage items** for your equipment. You can queue three dice during the opening countdown.
- **Exhibition** is a single duel. Tap **Campaign** on the selection screen to open the mode menu, then choose **Exhibition** to pick your opponent and starting items. The same menu opens the local leaderboard.
- **Private duel** lets one player create a room and the other join using its six-character code. Each player sets their own tray and items. A private match stays live while either player has **Menu** or **Settings** open.
- **Resume duel** restores a solo match saved in the current browser. Open **Menu** and choose **Save & exit** to return to the menu. **Continue duel** restores the match. Mid-round saves keep your tray order, bonus positions and relative scroll position. Older saves rebuild the tray from the dice you own. A new duel replaces the existing save when it starts.

## Player rulebook

<!-- rulebook -->
### Choose a Duel

**Read the score.** After the first gem, the teal and red badges on the portraits count gems claimed this round. The six jewels show who claimed each one. Ties and empty segments add nothing to either count. The HP bars decide the duel.

**Start at 100 HP.** Win by reducing your rival to zero. You have eight dice to contest six gems in a minute. A lead of one pip captures time just as fast as a lead of ten. Save dice for a moment when they can change who leads.

**Campaign is the default for a new solo game.** Pick your duelist and eight dice. The game draws the other three duelists in a random order. Your fourth opponent is your own reflection. Knock out all four to reach Endless.

**Stage 1 · Lucky Charm.** Tap the Charm above your tray before a throw. Your next three ordinary rolls are worth at least 3. Even a 6 spends a charge.

**Stage 2 · Healing Potion.** The button shows the exact HP you’ll recover. Wait until you have 80 HP or less to get the full 20 HP back, if you can afford to wait.

**Stage 3 · Revive Feather.** Keep it in your inventory. It automatically returns you to 10 HP after a lethal hit.

**Stage 4 · Void Die.** Face your mirror. Queue the Void Die to sweep away every live die on both sides when it lands. Check which dice will expire first before you spend it.

Each Campaign rival starts without items but can win one in a wager. You start each round with the stage item and one free slot. Use any prize before the round ends or it will be replaced.

**Prefer a single duel?** Tap **Campaign** on the selection screen and choose **Exhibition**. Pick either duelist independently, including a mirror match. Set the difficulty and choose up to two items. Your rival opens with that animal’s own hand and pair of items. Override CPU items with **Mirror player**, **Random** for two distinct items, or **Manual** for zero to two. The CPU draws a fresh random hand on later rounds and rematches.

In a **Private duel** on a game server, share the six-character room code. Each player chooses their own duelist, eight dice and up to two items. The code ignores letter case. After a three-second countdown, the server runs the clock. It stays live while a player opens the menu. A disconnect ends the room for both players. Waiting rooms expire after 15 minutes, active ones after an hour and finished rooms after two minutes. Private matches have no solo saves or campaign progress.

### Build Your Hand

Each duelist brings eight dice and two items. Both item slots start full. Remove one in setup or spend one during the duel to make room for a wager prize. Here are the starting hands in tray order.

**Renard** trusts his arithmetic. Lucky Charm protects his next three combat rolls from low faces. A Healing Potion lets him concede a small hit. His hand is Water, Fire, Grass, Ground, Electric, Fire, Water, Grass.

**Corbeau** waits for an overcommitment, then clears the table with Void Die. A Revive Feather is his last resort. His hand is Water, Electric, Generic, Water, Fire, Grass, Ground, Electric.

**Lièvre** has outrun death twice. Revive Feather gives him one more chance and Lucky Charm steadies his next sprint. His hand is Electric, Grass, Water, Electric, Ground, Fire, Grass, Electric.

**Blaireau** budgets for a long duel with a Healing Potion and two immune dice. He keeps a Void Die to erase a costly deficit. His hand is Ground, Generic, Grass, Ground, Water, Generic, Fire, Electric.

Edit any slot, including repeats. **Reset tray** restores that animal’s eight starting dice. **Shuffle** draws eight random dice. Your browser remembers each animal’s edits separately, even if you leave both item slots empty. Campaign supplies its own stage items.

Every accepted throw spends its slot for the round, even if the die is removed or cannot land. Grants can bring the round’s total to eleven dice. Spread your hand across the six gems. If the rival’s strongest die is about to disappear, waiting may let your smaller die regain control. Giving up a small hit can save a die for a later gem.

### Roll and Counter

**Read the table.** Your items sit above your dice at the bottom left. On a portrait phone, swipe across the tray to see more dice. **Sort dice** brings unused dice to the front, grouped by element. In solo play it groups the CPU’s remaining dice in the same order so you can compare hands. Each throw leaves your other dice in place. **Original** restores both orders. In solo play the upper right shows the CPU’s remaining dice, followed by its items. A die leaves that row as soon as the CPU commits it. Private hands stay hidden.

Each settled gem shows **You**, **CPU** (or **Rival**), **Tie**, or **–** for no control. The percentage under a won gem shows how long its winner led. A stolen wager changes who gets the item. The gem still records who controlled the segment.

Tap a ready die to join the shared queue. Throws resolve in the order they enter. You can reserve up to three in the solo countdown. A die preparing to roll counts among the three waiting places. Once its face appears and it starts tumbling, three dice can wait behind it. Private rooms accept throws when combat starts.

Every throw rolls a fresh face from 1 to 6. The first throw on an empty board within the opening second takes 0.15 seconds to reveal and 0.5 to land. Other throws take 0.5 seconds to reveal and 0.8 to land. Pips count from landing. The board holds ten dice in total. An ordinary die arriving on a full board is discarded and its slot stays spent.

**Water beats Fire, Fire beats Grass, Grass beats Ground, Ground beats Electric, and Electric beats Water.** At a contact between opposing dice, the winning element takes one pip from the other die regardless of face. A landing die can be hit and can reach through an unbroken friendly chain of its own element. Any other element breaks the chain. Generic contributes pips and takes or deals no elemental damage.

**For example**, Fire removes an opposing Grass 1. Against Grass 2, it leaves Grass 1. If your Fire rolled a 1 the two sides tie. Anything higher puts you ahead. A second Fire can finish the Grass.

**Reading a hit.** Follow the arrow from attacker to target. In “Their Ground #3 → your Electric #4 · 6→5”, Ground takes one pip from Electric. Match #3 and #4 to the small badges on the dice. These numbers show landing order and update as older dice leave the zone.

The incoming die’s contact and chain resolve first, then older neighboring pairs from left to right. An attacker can damage the same target once. A second attacker can take another pip. A die at zero leaves immediately and cannot counter. Newly exposed pairs can make contact on a later landing.

### Control the Table

A die lasts ten combat seconds after landing unless contact or Void removes it sooner. Each whole combat second, compare both sides’ live pip totals. The higher total earns one second of control. Equal totals earn neither side anything. When a sample and an expiry or landing coincide, sample the old board first, remove expired dice, then land the new die.

A die landing at 0.65 seconds counts for samples 1 through 10 and expires at 10.65. It can help you across a gem boundary. An empty zone is grey. Your total is on the left in blue and your rival’s on the right in orange-red. Even a single 1 gives you control if your opponent has nothing.

A round runs for 60 combat seconds, with six gems lasting ten seconds each. The tenth sample belongs to the ending gem. Countdown, solo pause, solo intermission and wagers stop the combat clock. An empty table or tray leaves the clock running.

### Resolve the Gems

The side with more sampled seconds claims the gem. Divide that side’s seconds by ten to get purity. A 6–2 split is 60% because the two neutral seconds remain in the denominator. HP changes when the gem settles. If neither side scored, nobody gains or loses anything. Any positive tie counts as Cracked at 50% and deals four damage to each, with no healing, dice grant or wager.

| Seconds | Grade | Hit | Heal |
| --- | --- | --- | --- |
| 0 each | Contested | 0 | 0 |
| 1 | Cracked | 2 | 1 |
| 2 | Cracked | 3 | 2 |
| 3 | Cracked | 5 | 3 |
| 4 | Cracked | 6 | 4 |
| 5 | Cracked | 8 | 5 |
| 6 | Refined | 11 | 8 |
| 7 | Flawless | 14 | 10 |
| 8 | Flawless | 17 | 11 |
| 9 | Mythic | 21 | 14 |
| 10 | Mythic | 23 | 16 |

Multiply purity by 18 for damage or 12 for healing. Apply the grade multiplier before rounding to the nearest whole number. Cracked uses 0.90, Refined 1.05, Flawless 1.15 and Mythic 1.30. A hit stops at zero HP. A wager delays the hit until the outcome.

Each round shuffles one **Damage**, one **Heal**, one **Generic grant**, one **Random grant**, one **Counter grant** and one **Wager**. The first five deal the ordinary hit on a clear win. Heal also restores the listed HP to the claimant, up to 100.

Generic gives a Generic die. Random gives one of the five elements. Counter samples an unspent elemental die from the rival’s tray and gives the element that beats it. If there are no eligible dice, you get a random element. Each grant adds a ready slot for that round.

### Wager an Item

A clear Wager gem presents a target from 6 to 16 and one independently drawn item. **Safe Strike** deals the ordinary hit without an item. **Wager** gives the claimant up to three separate six-sided rolls. These dice never come from the tray. Only items are at stake. Match the target exactly and you deal the ordinary hit plus win the displayed item if you have room.

After your first or second roll below the target, choose **Hold** to bank your total or **Roll** to try again. A third roll below the target banks your total automatically. The rival then starts at zero and gets up to three rolls. The rival must beat the bank without going above the target. Matching the bank on the last roll fails. The rival cannot hold or pass.

If the claimant exceeds the target, they lose no HP. The rival still gets up to three rolls, but must now match the target exactly.

A successful steal awards the item if the rival has room and deals zero damage. An overshoot or a third roll that fails to qualify ends the steal with neither damage nor an item for either player. There is only one steal attempt.

A full inventory leaves an item behind. The normal hit on an exact claimant roll still applies. Lucky Charm leaves wager faces alone. There is no human turn timer. Solo waits for **Continue** on the result, while private play advances automatically.

For a target of 9, a bank of 6 can be stolen with 7, 8 or 9. After a claimant bust, only 9 works. If the gem was won with seven seconds of control, the Safe Strike or exact claimant hit deals up to 14 HP.

### Use Your Items

You can carry two items. Tap one just above your dice tray during combat. The small items at the upper right belong to your rival. Items cannot be used during countdowns or wagers. Optional hints in Settings highlight useful moves.

**Healing Potion** restores up to 20 HP and is available below full health. **Revive Feather** is automatic and restores 10 HP at zero, consuming one Feather.

**Lucky Charm** raises a combat face of 1 or 2 to 3. Every non-Void combat reveal uses one charge, even on higher faces. The item stays in its slot until all three charges are used. It disarms between rounds and keeps unused charges. A partial Charm carried into the next Endless match also starts disarmed with its remaining charges.

**Void Die** enters the shared queue and clears both sides when it lands, including Generic and a full board. Later queued throws remain. You keep the item if the queue refuses it. Once accepted, it is spent even if the round ends before it lands.

### Finish the Duel

The solo recap shows who claimed each gem. Read the seconds below each one from left to right, yours first. A **6–2** split means you led for six seconds, the CPU led for two, and neither side led for the remaining two. See the [illustrated examples](RULES.md#between-rounds).

Finish a sixth-gem wager before moving on. Solo pauses when you open the menu. Use **Save & exit** to return later. Both sides check for a Feather before the fight ends, so two simultaneous revivals are possible. If neither can survive simultaneous zero, the CPU wins in solo and the guest wins in a private room. Having more HP at the end of one round simply gives you an advantage in the next.

Each new round clears the board, queue, spent markers and granted dice, then replenishes the starting eight. Solo offers **Continue with dice** or **Select new dice** and gives the CPU a new random hand. Exhibition carries HP and unused items. Campaign refreshes the player’s stage kit for each round against that rival. Private play advances with both players’ current HP, carried items and configured hands.

**After a Campaign victory**, choose **Next challenger** to keep your tray or **Select new dice** to revise it. Both duelists start the new fight at 100 HP in round 1. Defeat ends the run. **Restart campaign** begins again at stage 1 with zero points.

**Scoring.** Each victory adds your remaining HP once. Win with 72 HP and then 49 HP and your score is 121. Surviving another round against the same rival adds nothing yet. Losing adds zero.

**After the mirror**, choose **Begin Endless**. Your score carries over. Your first item selection starts empty. Pick up to two items. Later selections start with your unused items. Keep a partially used Charm and you keep its remaining charges. Tap it to arm it again.

Each Endless opponent is drawn from the other three duelists and gets two distinct random items. Both sides return to 100 HP. Your first Endless duel starts in round 1. Win in round 3 and your next opponent starts in round 4. Each Endless win adds one to your streak.

**Save your score** after an Endless defeat. Enter a name of up to 20 characters with at least one non-space character. The local leaderboard keeps the best 100 scores in this browser. Open it again from the game mode menu.
<!-- /rulebook -->

[Designer rules and payout tables](RULES.md) · [Original game comparison](docs/REFERENCE.md) · [Portrait film with sound](docs/preview/duel.mp4)

| Keyboard | Action |
| --- | --- |
| `1`–`9` | Throw the corresponding ready die |
| `R` | Accept a wager or roll during your turn |
| `H` | Pass on the offer or hold after rolling |
| `P` | Pause or continue solo play in place. In a private duel, open the live room menu. |
| `Esc` | Open the duel menu and pause solo play |
| `Tab`, `Enter`, `Space` | Navigate and activate standard controls |

The title screen opens at night on each launch. Tap the painting to listen without leaving the title. Use the day and night control to switch themes. Each theme has dedicated music for the title and character selection, nine shuffled duel pieces and its own sound bank. Settings offer independent switches for music, effects and ambience and reduced motion. The Atelier contains five cover studies, portrait expressions, sample dice, table finishes, and type specimens. A cover choice applies for the session. Loadout, difficulty, table finish, audio preferences, and local wins and losses use browser storage.

## Home illustration masks

After replacing a cover painting, check the bloom crops in [poppy-layout.ts](src/poppy-layout.ts) and run `npm run art:petals` with FFmpeg installed. The [offline tracer](scripts/trace-petals.ts) separates red petals and amber wings by color, closes small gaps, traces the largest connected silhouette in each crop and simplifies its outline. Review the [generated outlines](src/petal-outlines.ts) before rebuilding. The same geometry limits the painted area and flower touch response. The browser does no image analysis during play. Other articulated parts still use hand-placed landmarks.

## Refresh the illustrated guide

Run the full documentation build from the repository root after installing dependencies. Install the Playwright Firefox browser once, then repeat the second command whenever a build needs new portraits.

```sh
npx playwright install firefox
npm run build:docs
```

This builds the game, plays the [tutorial and setup](tests/illustrations.spec.ts), [live counter](tests/hints.spec.ts), [round recaps](tests/rounds.spec.ts) and [designer examples](tests/rule-issues.spec.ts) in Firefox, then runs the unit suite. The capture server uses port 5183. The command stays local and uses the current number in [build.ts](src/build.ts).

For a capture-only pass use `npm run docs:shots`. Each pass starts in an empty staging directory. The [capture script](scripts/stamp-portraits.ts) checks the combined image links in this README, [RULES.md](RULES.md) and [RULE_ISSUES.md](RULE_ISSUES.md) against the fresh 390 × 844 PNGs before replacing the published pictures. It updates the three build captions and the guide fingerprint. Identical images can produce no Git diff.

After capture, run `git diff --stat -- README.md RULES.md RULE_ISSUES.md docs/screens docs/issues` to review the whole set together. The build also tracks changes to the screenshot scripts themselves.

The fingerprint includes the cover paintings, portraits, enamel and other artwork in `public/art`, client code and styles, page template, dependency lockfile, browser configuration and the four capture scenarios. If any tracked input changes during the walkthrough, the script stops before copying pictures. Finish the edit and run the command again.

Review the [screens](docs/screens/) and [issue examples](docs/issues/) against their captions. The script cannot decide whether a rule is correct. Compare the [engine](src/engine.ts), [tutorial](src/tutorial.ts) and designer rulings when editing examples. For button clearance at 320, 390 and 430 pixels, run `npm run test:ui -- tests/illustrations.spec.ts`.

## Verify changes

Run `npm run test:apple` on macOS for focused Firefox and mobile WebKit coverage. The [input checks](tests/portrait-input.spec.ts) tap through the tutorial with motion enabled, repeat the Fire counter, resize the available height and navigate back from the rulebook. Firefox uses the keyboard for the same sequence. [The issue register](RULE_ISSUES.md) links the end-of-round cases to their tests.

WebKit emulation cannot verify physical Safari toolbars, thermal throttling or speaker balance. On an iPhone, repeat both Fire throws, dismiss the mode and item panels with the X, and check the lower border while the browser controls expand and collapse. Verify the table clock stays paused while reading in solo. Record the device, OS, browser, build number and lighting mode with any failure.

```sh
npm run build
npm test
npx playwright install firefox chromium webkit
npm run test:ui
```

`npm run test:ui -- --project=firefox` runs the primary portrait suite. The browser suite uses its own isolated Vite server on loopback port 5183. Leave that port free when starting a run. Both the room integration test and the browser suite require local TCP listeners. [Test strategy and maintenance](docs/ARCHITECTURE.md#verification)

## Reference and credits

[Dillon’s original game](https://rolluminati.netlify.app/) and its public browser bundle informed the gameplay review. This project has its own engine, UI, art and audio. [Design system](docs/DESIGN.md) · [Agent handover](AGENTS.md) · [How to record a portrait preview](docs/FILM.md)

The cover and character illustrations were made for this project with OpenAI. Audio credits and regeneration instructions are recorded per asset family, including Mutopia score contributors, Alexander Holm’s CC BY 3.0 Salamander Grand Piano samples, Kenney’s CC0 casino foley and the VSCO 2 Community Edition instruments. Several performances use CC BY-SA 4.0 scores. Keep the credits and applicable licenses with redistributed assets. [Bundled credits](public/credits.txt) · [Audio and tools](docs/AUDIO.md) · [Daytime repertoire](docs/DAYTIME.md) · [Night repertoire](docs/ENCORES.md)

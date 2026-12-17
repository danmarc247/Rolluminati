# Rolluminati

Rolluminati is a real-time elemental dice duel set in a Parisian salon. Play an exhibition against the CPU, challenge the four duelists in Campaign, or share a room code with a friend. The rebuild is designed for portrait phones first, with Firefox as the primary browser target and landscape and desktop layouts also supported.

[Rules for Dillon](RULES.md) · [Comparison with the published prototype](docs/PARITY.md) · [Sharing and metadata](docs/SHARING.md)

## Run locally

Use Node.js 22.12 or newer, or Node.js 20.19 or newer from the Node 20 series. Install the locked dependencies and start Vite.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. The development server also hosts private rooms. To open it from a phone on your local network, run `npm run dev -- --host` and open the network URL Vite prints.

For a built copy with private rooms, run the following and open port 4173.

```sh
npm run build
npm start
```

Set `HOST` or `PORT` to change the listening address. To host a room over the internet, both players must use the same public origin and the deployment must forward WebSocket upgrades to the Node process. [Multiplayer setup and deployment](docs/MULTIPLAYER.md)

## Play a duel

- **How to play** opens five interactive lessons covering throws, counters, gem control, wagers, and items.
- **Play vs CPU** opens exhibition setup. Choose your duelist and rival, choose a difficulty, and edit your eight-die tray and up to two starting items. The **Exhibition** control opens CPU item settings, Campaign and the local leaderboard. You can queue three dice during the opening countdown.
- **Campaign** draws three opponents and then your own mirror. Win all four to enter Endless. Your remaining HP from each victory adds to the run score.
- **Private duel** lets one player create a room and the other join using its six-character code. Each player sets their own tray and items. A private match stays live while either player has **Menu** or **Settings** open.
- **Resume duel** restores a solo match saved in the current browser. Open **Menu** and choose **Save & exit** to return to the menu. **Continue duel** restores the match. A new duel replaces the existing save when it starts.

Tap a ready die to spend it. Keep a few in reserve. A roll lasts ten seconds on the table and that slot stays empty through the end of the round. The higher live total earns one control point per second. An elemental counter takes one pip from the opposing die it touches. Hold a gem for longer to improve its grade and the strength of the hit. One of the six gems per round starts a wager, and three award extra dice. Win by knockout.

[Designer rules and payout tables](RULES.md) · [Original game comparison](docs/REFERENCE.md) · [Portrait film with sound](docs/preview/duel.mp4)

| Keyboard | Action |
| --- | --- |
| `1`–`9` | Throw the corresponding ready die |
| `R` | Accept a wager or roll during your turn |
| `H` | Pass on the offer or hold after rolling |
| `P` | Pause or continue solo play in place. In a private duel, open the live room menu. |
| `Esc` | Open the duel menu and pause solo play |
| `Tab`, `Enter`, `Space` | Navigate and activate standard controls |

The title screen opens at night on each launch. Tap the painting to listen without leaving the title. Use the day and night control to switch themes. Each theme has dedicated music for the title and character selection, eight shuffled duel pieces and its own sound bank. Settings offer independent switches for music, effects and ambience and reduced motion. The Atelier contains five cover studies, portrait expressions, sample dice, table finishes, and type specimens. A cover choice applies for the session. Loadout, difficulty, table finish, audio preferences, and local wins and losses use browser storage.

## Verify changes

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

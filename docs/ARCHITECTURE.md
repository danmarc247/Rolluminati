# Architecture and handover

Rolluminati has one TypeScript rules engine shared by the browser and the Node room server. The browser uses DOM controls, CSS layouts, Web Audio, and an optional Three.js dice layer. Vite builds the client and attaches the room server in development and preview. Production Node serves the built files and room endpoint on a single origin.

## Ownership and entry points

| Area | Source | Responsibility |
| --- | --- | --- |
| Rules and data | [types.ts](../src/types.ts), [engine.ts](../src/engine.ts) | Game state, eight-slot trays, item inventory, die expiry, gem payouts, wager turns, knockout, and event emission |
| Strategy and progression | [cpu.ts](../src/cpu.ts), [campaign.ts](../src/campaign.ts), [snapshot.ts](../src/snapshot.ts) | CPU choices, challenge order, local scores and validated resume state |
| Menu and setup | [main.ts](../src/main.ts), [setup.ts](../src/setup.ts), [loadouts.ts](../src/loadouts.ts), [ui.ts](../src/ui.ts) | Title, modal actions, settings, CPU and room setup, and loadout editing |
| Match sessions | [match.ts](../src/match.ts), [network.ts](../src/network.ts) | Countdown, clocks, input routing, save and resume, room connections, and teardown |
| Gameplay view | [board.ts](../src/board.ts), [board.css](../src/board.css), [dice.ts](../src/dice.ts) | Play controls, visual feedback, status, and optional 3D rendering |
| Playable help and gallery | [tutorial.ts](../src/tutorial.ts), [atelier.ts](../src/atelier.ts), [art.ts](../src/art.ts) | Rules exercises, five cover studies, portrait expressions, table finishes, and shared art markup |
| Preferences and audio | [preferences.ts](../src/preferences.ts), [sound.ts](../src/sound.ts) | Local settings, theme-dependent music and cues, gesture unlock, and fades |
| Room authority | [rooms.ts](../server/rooms.ts), [start.ts](../server/start.ts), [vite.config.ts](../vite.config.ts) | Room admission, validated actions, authoritative time and state, WebSocket upgrades, and production static files |

## Game state and time

The engine mutates a `State` passed by its caller. `createGame` builds trays and inventories, `act` validates and applies one action for a specified side, and `advance` applies elapsed milliseconds. Inject a random function into these entry points for deterministic tests and tutorial exercises. `createCpu` produces a controller for side 1. Its reaction timer belongs to the controller instance.

A throw immediately spends a slot. The roll joins a common queue with three places. A preparing roll occupies one of those places until reveal. Animation continues outside the queue and transfers the result into combat at landing. The numeric countdown permits up to three solo reservations. An unspent opposing element can influence the Counter Die award. Extra dice fill spent recesses before expanding the visible hand. A die's slot stays spent when its ten seconds expire.

Advance to the earliest of a sample boundary, a die expiry, a roll reveal, a landing and the end of the caller's timestep. At a shared timestamp, sample control first, expire dice, settle the gem and then process any roll that remains. The wager freezes the combat clock, including queued rolls and expiry. It has no separate timeout. Damage, Heal and Wager are the eligible final gems when dealing a new round. At the round boundary clear all dice and waiting rolls, leaving cancelled Void items equipped. Disarm Charm and store partial charges against their inventory slot. In solo, pause for a recap and redraw the CPU tray. In a room both human hands refill automatically. Apply Feather revivals, then any 2 HP recovery from a clear Heal gem, before recording a knockout or private draw. See [the full rules](../RULES.md).

A bounded event history supplies audiovisual feedback. IDs increase within a match even as old events leave the buffer. State fields remain the source of truth for gameplay and for a late-rendered snapshot. A view can skip old sounds and still recover the complete score, board, and inventory.

## Solo, tutorial, and online sessions

Solo uses the browser animation clock, updates the shared engine in small steps, and paints the DOM at a lower rate. The tutorial uses controlled random inputs and advances time explicitly for individual lessons. These two paths can run without a room connection after the page loads.

Solo preferences live in `localStorage` under `rolluminati.1`. The selected animal uses the top-level tray and inventory. Other edited hands live under `loadouts`, indexed by animal. The migration treats the old stock eight with an empty inventory as the legacy default. It preserves any edited hand or equipped item. Empty choices in the new format remain empty. The match snapshot lives under `rolluminati.duel.4` and stores engine state, portraits, difficulty and optional campaign metadata. The engine state has two equipped item slots per side. The campaign metadata separately stores unequipped copies and their partial Charm charges. It also lets a Campaign or Endless victory resume at the outcome so the next loadout can include unspent and newly awarded items. Exhibition results and Campaign or Endless losses clear the save. In Campaign only the fourth challenge is a mirror match. Exhibition and private play allow any pairing. Scores live independently in `rolluminati_leaderboard_v1`. Periodic snapshots use idle time. Accepted solo actions, pauses and page exit flush immediately where browser storage allows it. Hiding the tab pauses solo play. Resume rebuilds the view and CPU controller from the snapshot. The CPU reaction interval and future random sequence start fresh. A save is tied to a browser profile and origin, and invalid or inaccessible storage may leave the menu with no resumable duel.

A private client submits trays and items upon admission, then submits action intents over `/rolluminati-room`. The server assigns each socket a side, advances a monotonic clock and validates the incoming match, round and applicable item or wager guard before applying the action. It publishes authoritative snapshots to both players. The room code and role arrive before the first playing snapshot, and a start signal lets both browsers show their local countdown. After a draw, both players must opt in to advance to a new match in that room. The browser waits for authoritative state before showing the effect of an action. Use the same game client and server version when deploying wire changes.

Rooms are process-local. A restart or player disconnect ends the room. Codes grant entry to one guest, with no account, reconnection, or cross-device save. The server bounds room capacity, message size and rate, socket backpressure, and room lifetime. A production reverse proxy needs to route both players to one room-owning process, preserve the public Host value for the origin check, and pass the WebSocket upgrade. [Deployment details](MULTIPLAYER.md)

## Presentation and assets

The CSS layout and actual HTML buttons own geometry and input. The Three.js layer draws over existing landing nodes and uses the same state as the native dice display. It loads dynamically, caps pixel density, and renders new frames during animation and resize. Keep the native fallback legible and usable when WebGL is unavailable. Test phone portrait with Firefox first, then desktop landscape and mobile WebKit. Preserve touch targets, visible focus, and controls usable through native keyboard activation.

The first title reveal is night. The session can switch between night and day or show a cover chosen in the Atelier. Table finish is stored separately. Keep appropriate landscape and portrait image sources and review both title states when editing shared CSS. Art lives under `public/art/`. Browser-ready music and sound effects live under `public/audio/`. Night and day each stream eleven tracks. The title and casting assignments are fixed, leaving nine duel pieces per light. The first gesture unlocks audio, then the active music and cue bank follow the theme. Pause, tab visibility, and theme changes adjust gain. The authoring tools and piano samples are needed only to rebuild assets. [Audio pipeline and sources](AUDIO.md) · [Daytime credits](DAYTIME.md) · [Night credits](ENCORES.md)

## Verification

| Command | Scope |
| --- | --- |
| `npm run build` | Strict TypeScript check and production Vite build |
| `npm test` | Rules, asset families, regressions, and local WebSocket integration tests |
| `npm run test:ui` | Playwright in Firefox portrait, Chromium desktop, and WebKit mobile |
| `npm run test:ui -- --project=firefox` | Primary browser pass |
| `npm run build && npm start` | Manual smoke test of the production server and built assets |

Use [engine.test.ts](../tests/engine.test.ts) for happy paths and deterministic rule examples, and [regressions.test.ts](../tests/regressions.test.ts) for failure boundaries and invariant coverage. Assert effects at exact expiry or payout boundaries, including a wager on the sixth gem and an update spanning the boundary. A fixed seed makes a long sequence repeatable and avoids depending on real time. Place wire validation and multi-client synchronization cases in [rooms.test.ts](../tests/rooms.test.ts). It binds an ephemeral loopback port. Cover player interactions in [game.spec.ts](../tests/game.spec.ts). Playwright uses assertions and locator state to wait for the UI, starts Vite on 5183, and writes failure screenshots under `test-results/`. Use an isolated browser context when testing fresh preferences or separate player profiles.

For a typography change, run the Firefox cases in [enamel spacing](../tests/enamel-spacing.spec.ts), [combat typography](../tests/typography.spec.ts) and [menu captions](../tests/menu-type.spec.ts). The first two inspect the painted glyphs. The menu pass checks the line boxes and the visual controls. The combat report contains the captures and a JSON table for each palette and viewport. [Gesture tests](../tests/gestures.spec.ts) follow individual motion tracks, including mid-dissolve changes. [Dissolve tests](../tests/dissolve.spec.ts) distinguish the moment the die leaves scoring from the last frame of the decorative exit.

Manual checks complement the automated matrix. Review an actual portrait handset for touch comfort, audio unlock, muted startup, reduced motion, theme changes, and portrait artwork. Check a duel with WebGL unavailable. Exercise production room creation and a full audio track transition when changing deployment or audio streaming. The emulated Playwright viewports and reduced-motion setting do not establish device frame rate or exercise every animation path.

## Current limitations

- Resuming preserves committed outcomes. The CPU reaction interval and future random rolls start fresh. The load validator ignores older saves from development versions with incompatible hand and Charm state.
- The room owner publishes full state at a 50 ms tick. A production load test with many remote rooms is still advisable. Requests carry the current match and round. Item and wager actions also identify the visible inventory revision or decision.
- The film and frame profiles are local browser artifacts. Neither substitutes for touch, audio and thermal measurements on a physical phone.
- The match save includes active wagers and resolved outcomes. Resuming a nonlethal sixth-gem receipt starts the next round with the committed HP and inventory. The unread receipt and previous round recap are part of the current view.

## Release checklist

1. Run the tests on an isolated port after any shared rule change. Vite test mode disables hot reloading. Restart a running test server before checking revised client code.
2. Run the production profile in [the design guide](DESIGN.md) with no competing browser tests. Inspect the p95, longest frame and diagnostics alongside the mean rate.
3. Exercise two clients on the built server. Check room synchrony and deliberate exit, plus a separate saved solo wager.
4. Regenerate the [portrait film](FILM.md) and review both palettes on short and tall phones. Keep the shared glyph, crop, spacing and interaction checks current.

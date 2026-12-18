# Rolluminati maintainer guide

Read [README.md](README.md) for run commands and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for ownership, timekeeping, persistence, browser coverage, and deployment. Use [RULES.md](RULES.md) for the rebuild’s gameplay contract. Check [open questions](RULE_ISSUES.md) and [resolved rulings](RULE_RESOLVED.md) before proposing changes. Use [docs/DESIGN.md](docs/DESIGN.md) for color, type and motion, and [docs/REFERENCE.md](docs/REFERENCE.md) when a request refers to the original game.

## Preserve the agreed design

- Build for portrait phones first and use Firefox portrait as the primary browser check. Review Chromium desktop and mobile WebKit for shared layout, input, and audio changes.
- Keep the two themes functional. The initial cover opens at night, the day/night control swaps themes, and the Atelier shows five cover studies. Preserve keyboard access, reduced motion, real DOM controls, and the native dice presentation when WebGL is unavailable.
- The rebuild has eight spendable dice per side and six gems per round. Each spend lasts the round. A die lasts ten seconds in combat. Use the same queue capacity check for humans, CPU and items. Preserve the current control-time, counter, knockout, item, and wager rules unless the user asks for a rules change. Campaign, Endless and the local leaderboard use the same engine as Exhibition. Private play uses the room server.
- Keep playable areas, input, and text legible in both treatments. Prefer existing art and tokens when extending a screen.

## Code and assets

- Keep rules in `src/engine.ts` and shared models in `src/types.ts`. Preserve deterministic RNG injection and use `traySize` for validation. Avoid introducing a second implementation for a view, tutorial, or socket.
- Route actions through the engine. The client owns solo play and the server owns private play. Assign the online side from the socket, validate inputs before state mutation, and preserve teardown when adding asynchronous browser work.
- Check browser snapshots and room messages when changing `State`, `Action`, or inventory. Existing solo saves may still be present on a device. Version or validate incompatible data and handle the failure cleanly.
- Preserve bundled audio fallbacks in both Opus and MP3. Verify contributor attribution and derivative license before adding or re-rendering material. Update the relevant credits and reproduction instructions in [AUDIO.md](docs/AUDIO.md), [DAYTIME.md](docs/DAYTIME.md), or [ENCORES.md](docs/ENCORES.md).
- Keep previews in portrait orientation for both lighting modes. Keep temporary MIDI inputs, sample libraries, browser reports, and rebuild intermediates outside the committed assets. The game ships the ready-to-play output from the authoring pipeline.

## Preview builds

- Update AGENT_HANDOVER.md for every build. Start the newest note with a second-level heading matching the build number, for example `## Build 259`. Review the other four guides and run `npm run build:docs` before committing.

- Advance `buildNumber` in `src/build.ts` before every release, including each push to `main`. The Pages workflow checks that the build number increased. Keep the saved-game format independent of this number. Verify the number in Settings on both the cover and the table before sharing the build. For each requested release, test the server and Pages editions, commit, push to `main`, watch the workflow and run `node scripts/check-pages.mjs` on the live site. See [Pages deployment](docs/SHARING.md#github-pages).

## Check the changed behavior

- Run `npm run build` for TypeScript and production asset integration. Use `npm test` for engine and multiplayer contract changes.
- Prefer deterministic Node tests for rules and boundaries, real loopback sockets for wire behavior, and Playwright for UI regressions. Use `npm run test:ui -- --project=firefox` for the first browser pass and the full suite for shared behavior.
- Add regression cases for a specific gap. Test public entry points using the smallest setup that reproduces the failure. Wait on observable state in UI tests and avoid sleeps that only guess at completion.
- When touching the game clock, check edge cases at simultaneous expiry and gem completion, a wager with no combat time advancing, the sixth gem, tab visibility, and solo resume. When touching room lifecycle, verify joining from two clients and that leaving ends both live views.
- For presentation changes beyond automated coverage, record which viewports, themes, and input modes you checked. For audio changes, verify gesture unlock, format fallback, and the theme transition as applicable.

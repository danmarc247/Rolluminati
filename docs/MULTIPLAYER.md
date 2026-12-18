# Private multiplayer

Open Rolluminati and choose private multiplayer. The host creates a room and shares the six-character code with one friend. The guest enters the code on the same Rolluminati server. Both players get a three-second countdown when the guest joins. Room codes are case-insensitive.

Both players can choose a duelist before joining, including the same character. The server sends both players the chosen pair before the countdown begins.

## Run locally

Run `npm install` and `npm run dev`. Open the URL Vite prints in two browser windows to try hosting and joining. To play over a local network during development, run `npm run dev -- --host` and have both players open the host machine's local network URL.

## Host the built game

Run `npm run build` and `npm start`. The Node server serves `dist` and accepts room WebSockets at `/rolluminati-room`. It listens on port 4173 by default. Set `PORT` or `HOST` to change the listening address. For internet play, route HTTPS and WebSocket upgrades through the same public hostname and preserve that hostname in the upstream `Host` header.

The Node process owns the clock, dice rolls, actions, and scores. Rooms live in memory on a single server instance. Keep both players on that instance. Closing a tab or leaving the room ends the session for both players. Waiting rooms expire after 15 minutes. A match can last up to an hour, and results expire after two minutes. If both duelists remain at zero HP after revival, the match ends in a draw. Both players can choose **Rematch** to start a fresh duel with their opening loadouts in the same room.

Each action request includes the match and round. The server advances the authoritative clock before comparing them. A throw that arrives after the round changes leaves the next tray untouched. Item requests also include the player's current inventory revision, so a delayed request cannot use a different copy after slots shift.

Wager, Safe Strike, Roll, and Hold identify the wager decision the player saw, including the gem, phase, turn, and number of rolls. For a stale action, the server sends the current state to both players.

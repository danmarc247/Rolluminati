# Private multiplayer

Open Rolluminati and choose private multiplayer. The host creates a room and shares the six-character code with one friend. The guest enters the code on the same Rolluminati server. Both players get a three-second countdown when the guest joins. Room codes are case-insensitive.

Both players can choose a duelist before joining. When both choose the same character, the host keeps that choice and the guest plays as the next character in the cast. The server sends both players the resolved pair before the countdown begins. A player joining without a character choice defaults to Renard for the host or Corbeau for the guest.

## Run locally

Run `npm install` and `npm run dev`. Open the URL Vite prints in two browser windows to try hosting and joining. To play over a local network during development, run `npm run dev -- --host` and have both players open the host machine's local network URL.

## Host the built game

Run `npm run build` and `npm start`. The Node server serves `dist` and accepts room WebSockets at `/rolluminati-room`. It listens on port 4173 by default. Set `PORT` or `HOST` to change the listening address. For internet play, route HTTPS and WebSocket upgrades through the same public hostname and preserve that hostname in the upstream `Host` header.

The Node process owns the clock, dice rolls, actions, and scores. Rooms live in memory on a single server instance. Keep both players on that instance. Closing a tab or leaving the room ends the session for both players. Waiting rooms expire after 15 minutes. A match can last up to an hour, and results expire after two minutes.

Current clients attach the server's latest inventory revision when using an item. The server checks that revision against the player's current inventory before applying the action. This prevents a delayed request from using another item after the slots shift, even when both items are the same type. The revision is independent for each player.

Wager, Safe Strike, Roll, and Hold also identify the wager position the player saw, including the round, gem, phase, turn, and number of rolls. The server checks the position after advancing the authoritative clock. A stale request leaves the action unapplied and sends the current state to both players. Older clients that omit the optional request check retain legacy behavior.

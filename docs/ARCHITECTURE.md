# Architecture

One Node process serves static pages and a WebSocket endpoint. The server is the single source of truth: it generates cards, draws numbers and validates claims. Browsers only render and send intents.

```
phones (index.html) ──┐
                      ├── WebSocket /ws ── src/app.js ── src/game.js ── src/card.js
laptop (admin.html) ──┘                        │
                                       src/tunnel.js ── cloudflared (optional)
```

## Game model (`src/game.js`)

- `stage`: 1 = Çinko 1, 2 = Çinko 2, 3 = Tombala, 4 = finished.
- A claim at stage `n` is valid if the claimant's card has at least `n` rows fully covered by the **drawn** numbers (the client's own marks are never trusted).
- A valid claim records a winner and advances the stage. The first valid claim processed wins.
- `reset()` creates a new `gameId`, clears draws and winners, and regenerates every known player's card.

## Cards (`src/card.js`)

Each of the 3 rows picks 5 of the 9 columns at random. Layouts where a column is empty are rejected and retried. Each column draws its numbers from its decade and sorts them top to bottom.

## WebSocket protocol

All messages are JSON on `/ws` (max 4 KB each).

Client to server:

| Message | From | Effect |
| --- | --- | --- |
| `{type:"join", id, name}` | player | Registers or reconnects a player (`id` is a random id kept in the phone's localStorage) |
| `{type:"claim"}` | player | Claim the current stage |
| `{type:"admin", key}` | admin | Authenticates as admin. 5 wrong keys close the connection |
| `{type:"draw"}` | admin | Draw a number |
| `{type:"reset"}` | admin | Start a new game |

Server to client:

| Message | To | Meaning |
| --- | --- | --- |
| `{type:"card", card, gameId}` | player | The player's card (on join and after a reset) |
| `{type:"state", state}` | everyone | `{gameId, drawn[], stage, stageLabel, winners[], playerCount}`. Admins also get `players[]` |
| `{type:"claimResult", ok, win?, reason?}` | claimant | Result of a claim. Reasons: `invalid`, `game-over`, `unknown-player` |
| `{type:"error", error}` | sender | `name-required`, `game-full`, `bad-key` |

HTTP: `GET /` player page, `GET /admin` admin page, `GET /api/info` returns `{urls, tunnelUrl}`.

## Security notes

- Meant for trusted party use. State is in memory, there are no accounts.
- The admin page is protected by a random key compared in constant time. Treat the admin link as a password, especially when the tunnel is on.
- Player names are rendered with `textContent`, never as HTML.
- Oversized messages and socket errors drop that client, never the server.

## Tunnel (`src/tunnel.js`)

Spawns `cloudflared tunnel --url http://localhost:PORT`, watches its output for the `https://*.trycloudflare.com` address and exposes it via `/api/info`. The tunnel is killed when the server exits. If `cloudflared` is not installed, the game keeps running locally.

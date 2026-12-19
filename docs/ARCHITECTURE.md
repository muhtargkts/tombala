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

## One card per person

The card belongs to the player id (random, kept in the phone's localStorage) and is stored on the server. Regenerating replaces it. Names are normalised (trim, collapse spaces, Turkish-aware lowercase) and must be unique, which stops a second device or private tab from getting a second card under the same name. A game is "started" after the first draw; regeneration is only allowed before that. This is a party-level guard, not identity verification: someone can still join with a different name on a second phone, and the host can see the roster.

## Leaderboard

Marks are reported by the phones but never trusted for prizes. `Game.leaderboard()` counts a mark only if the number is also in `drawn` (`marked`), reports other marks as `wrong`, and computes `remaining` = numbers still missing for the current stage (sum of the `stage` best rows). Sort: `marked` desc, `remaining` asc, name; equal on both = same rank. Entries contain names and counts only, never player ids, because the state is broadcast to every phone. Claims are still validated against `drawn` alone.

## Cards (`src/card.js`)

Each of the 3 rows picks 5 of the 9 columns at random. Layouts where a column is empty are rejected and retried. Each column draws its numbers from its decade and sorts them top to bottom.

## WebSocket protocol

All messages are JSON on `/ws` (max 4 KB each).

Client to server:

| Message | From | Effect |
| --- | --- | --- |
| `{type:"join", id, name}` | player | Registers or reconnects a player (`id` is a random id kept in the phone's localStorage) |
| `{type:"claim"}` | player | Claim the current stage |
| `{type:"marks", marks:[n…]}` | player | Report tapped numbers (only numbers on the player's card are kept; max 15). Broadcasts are coalesced (250 ms) |
| `{type:"regenerate"}` | player | Replace own card with a new one. Refused after the first draw |
| `{type:"remove", id}` | admin | Remove a player and free their name |
| `{type:"admin", key}` | admin | Authenticates as admin. 5 wrong keys close the connection |
| `{type:"draw"}` | admin | Draw a number |
| `{type:"publicUrl", url}` | admin | Set (or clear with empty `url`) the internet link shown as a QR. Only the origin of an http(s) URL is kept. Replies `{type:"publicUrl", url}` or `bad-url` |
| `{type:"reset"}` | admin | Start a new game |

Server to client:

| Message | To | Meaning |
| --- | --- | --- |
| `{type:"card", card, gameId, regenerated?}` | player | The player's card (on join, regenerate and reset) |
| `{type:"removed"}` | player | The admin removed you; go back to the join form |
| `{type:"state", state}` | everyone | `{gameId, drawn[], stage, stageLabel, winners[], playerCount, leaderboard[]}`. Admins also get `players[]` (`{id, name}`) |
| `{type:"claimResult", ok, win?, reason?}` | claimant | Result of a claim. Reasons: `invalid`, `game-over`, `unknown-player` |
| `{type:"error", error}` | sender | `name-required`, `name-taken`, `game-full`, `game-started`, `bad-key` |

HTTP: `GET /` player page, `GET /admin` admin page, `GET /api/info` returns `{urls, tunnelUrl}`, `GET /api/qr?u=<join url>` returns a QR code as SVG (only for this server's own addresses).

## Languages

The server only sends language-neutral data (stage numbers, error codes). All text lives in `public/i18n.js` (`tr`, `en`) and is applied client-side via `data-i18n*` attributes and `t(key, vars)`. The language is stored in `localStorage` per device. The server console output is English.

## Security notes

- Meant for trusted party use. State is in memory, there are no accounts.
- The admin page is protected by a random key compared in constant time. Treat the admin link as a password, especially when the tunnel is on.
- Player names are rendered with `textContent`, never as HTML.
- Oversized messages and socket errors drop that client, never the server.

## Tunnel (`src/tunnel.js`)

Spawns `cloudflared tunnel --url http://localhost:PORT`, watches its output for the `https://*.trycloudflare.com` address and exposes it via `/api/info`. The tunnel is killed when the server exits. If `cloudflared` is not installed, the game keeps running locally.

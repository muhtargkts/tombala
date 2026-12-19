# Tombala 🎱

Turkish **Tombala** for house parties. Guests open a page on their phone and get a card; the host draws numbers from a laptop.

## Run

```sh
npm install
npm start
```

The console prints:

- **Player URL** (LAN IP) – share it with guests on the same Wi-Fi.
- **Admin URL** with a random key – open it on the laptop. Set `ADMIN_KEY` and `PORT` env vars to fix them.

Not on the same network? Use a Cloudflare quick tunnel and share the URL it prints:

```sh
cloudflared tunnel --url http://localhost:3000
```

## Rules

Standard card: 3 rows × 9 columns, 5 numbers per row, numbers 1–90.

1. **Çinko 1** – first player to complete one row.
2. **Çinko 2** – first player to complete two rows.
3. **Tombala** – first player to complete all numbers.

Players tap numbers to mark them, then press the claim button. The server checks the claim against the numbers actually drawn: a valid claim wins the stage (first claim wins), a false one is rejected. Cards are issued by the server and stored on the phone, so refreshing or reconnecting keeps the same card.

## Test

```sh
npm test
```

## Layout

- `src/card.js` – card generation and row checking
- `src/game.js` – game state and rules
- `src/server.js` – Express + WebSocket server
- `public/` – player (`index.html`) and admin (`admin.html`) pages

# Tombala 🎱

Turkish **Tombala** for house parties. Guests open a web page on their phone and get their own card. The host runs the game from a laptop and draws the numbers. Nothing to install on the phones.

- **Phones** = player cards (tap numbers to mark, press the button to call Çinko / Tombala)
- **Laptop** = admin screen (draw numbers, see the board, winners and players)
- Works on your **home Wi-Fi**, or over the **internet** through a free Cloudflare tunnel

## Contents

1. [Quick start](#quick-start)
2. [Language](#language-türkçe--english)
3. [How to play](#how-to-play)
4. [Connecting phones](#connecting-phones)
   - [Option A: same Wi-Fi](#option-a-same-wi-fi-default)
   - [Option B: internet via Cloudflare](#option-b-internet-via-cloudflare-tunnel)
5. [Configuration](#configuration)
6. [Troubleshooting](#troubleshooting)
7. [Rules reference](#rules-reference)
8. [Development](#development)

## Quick start

Requirements: [Node.js](https://nodejs.org) 20 or newer (check with `node -v`).

```sh
git clone https://github.com/muhtargkts/tombala.git
cd tombala
npm install
npm start
```

You will see something like:

```
🎱 Tombala is running!

Players on the same Wi-Fi:
  http://192.168.1.23:3000

Admin (open on the laptop):
  http://localhost:3000/admin?key=a1b2c3d4e5f6
```

1. Open the **Admin** link in the laptop's browser (keep the whole link, the `key` is your password).
2. Guests scan the **QR code** on the admin screen (or open the Players link). They type a name and get a card.
3. Press **Sayı Çek** (or the Space bar) to draw a number.

Stop the server with `Ctrl+C`.

## Language (Türkçe / English)

Both the player page and the admin page have a **TR | EN** switch (top right). The choice is saved per device, so the host can run the admin screen in Turkish while an English-speaking guest uses English on their phone. The first time, the language follows the browser language (Turkish if the browser is Turkish, otherwise English). Switching is instant and keeps the game running.

To change a text or add a language, edit the dictionaries at the top of `public/i18n.js`. A test checks that every key exists in both languages.

## How to play

**Host (laptop admin page)**

| Control | What it does |
| --- | --- |
| **Sayı Çek** / Space bar | Draws a random number that has not been drawn yet |
| Board (1-90) | Shows which numbers are out |
| "Sıradaki" banner | Which prize is being played now |
| Winners list | Who won Çinko 1, Çinko 2 and Tombala |
| **Yeni Oyun** | Starts a new game and gives every player a fresh card |

**Joining by QR code:** press **📱 Katıl (QR)** (English: **📱 Join (QR)**) in the top bar (it pulses until the first number is drawn). A large QR code opens in a window, perfect for a TV or screen share. If there is also an internet link, tabs let you switch between 🌐 **İnternet** (the Cloudflare link) and 📶 **Aynı Wi-Fi** (the laptop's local address; one tab per network if the laptop has several). **Linki kopyala** copies the link to paste into a chat group. Close the window with ×, Esc, or a click outside. Tip: bookmark `/admin?key=…#qr` to open the window automatically.

If you started `cloudflared` yourself (or use a named tunnel / your own domain), the server does not know the link. Either paste it into the field at the bottom of that window, or start with `PUBLIC_URL=https://your-link npm start`. The tab appears right away.

**Drawing:** each draw plays a short rolling-ball animation. The number lands after about a second and is only then marked on the board, so nobody sees it early on a shared screen. Phones play the same animation and vibrate briefly when the number lands (if the phone supports it). Animations are skipped for people who enabled "reduce motion" on their device.

The **🏅 Sıralama** panel on the right lists every player with their rank, a progress bar, marked numbers out of 15 and how many numbers they still need for the current prize ("3 kaldı"). **✋** means they could call the prize right now. **✗ n** means they marked n numbers that have not been drawn yet (those do not count). Click **×** next to a name to remove that player (see "One card per person" below).

Announce each number out loud as well, as in the real game.

**Players (phones)**

1. Scan the QR code (or open the link), type your name, tap **Katıl**. You get a card.
2. Don't like your card? Tap **🔄 Kartı değiştir** for a new one. You can do this as often as you like **until the first number is drawn**. After that, the button disappears and the card is final.
3. When a number is called, tap it on your card to mark it. Tap again to unmark.
4. When you complete the required rows, press the big button at the bottom (**Çinko 1!**, **Çinko 2!** or **Tombala!**).
5. The server checks your claim against the numbers that were really drawn. A wrong claim shows an error and the game continues. A correct claim wins the prize.

**Ranking.** Everybody sees a small leaderboard (top 5 and your own place) under the card. It is based on the numbers you mark: a mark counts only if that number has really been drawn. Ties are broken by who needs fewer numbers for the current prize. The ranking is for fun; prizes are still decided by the claim button.

**One card per person.** Every player has exactly one card; changing the card replaces it, it never adds a second one. Names are unique (case and extra spaces ignored), so nobody can join twice from a second phone or a private tab with the same name. If someone really needs to come back from a new device or after clearing their browser data, the host removes the old entry with **×** on the admin page and the name is free again.

Your card is saved on your phone. If you refresh the page, lock the phone or lose Wi-Fi for a moment, you reconnect with **the same card**. Use the same phone and browser to get it back.

## Connecting phones

### Option A: same Wi-Fi (default)

Everyone, including the laptop, must be on the **same Wi-Fi network**. Phones open the `http://192.168.x.x:3000` link printed in the console. The link can be pasted into a chat group or turned into a QR code with any QR generator.

This is the fastest option and works without internet access.

### Option B: internet via Cloudflare tunnel

Use this if guests cannot reach the laptop on Wi-Fi (guest network, "client isolation" on the router, some office or hotel networks) or if people join remotely.

1. Install `cloudflared` once (no account needed):
   - macOS: `brew install cloudflared`
   - Windows: `winget install --id Cloudflare.cloudflared`
   - Linux and others: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
2. Start the game with the tunnel:
   ```sh
   npm run start:tunnel
   ```
3. After a few seconds the console prints an extra link:
   ```
   Players from anywhere (internet):
     https://some-random-words.trycloudflare.com
   ```
   Share that link. It works on any network, including mobile data. The admin page also shows it.

Notes:

- The link is **random and changes every time** you start the tunnel. It is free and needs no Cloudflare account ("quick tunnel").
- Traffic is HTTPS. The admin page is public on that address too, but it is protected by the random admin `key`. **Do not share the admin link.**
- If `cloudflared` is missing or fails, the local Wi-Fi game still runs and the console tells you why.
- You can also run the tunnel yourself: `cloudflared tunnel --url http://localhost:3000`, then paste the link into the admin lobby or start the game with `PUBLIC_URL=<link> npm start`.
- Quick tunnels are meant for casual use. For a permanent address, set up a named Cloudflare tunnel (see Cloudflare docs) and point it at `http://localhost:3000`.

## Configuration

Environment variables (all optional):

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |
| `ADMIN_KEY` | random, printed at startup | Password for the admin page. Set it to keep the same admin link across restarts |
| `PUBLIC_URL` | none | Public/internet link to show as a QR code when you run the tunnel yourself. Not needed with `npm run start:tunnel` |
| `TUNNEL` | off | `1` / `true` starts the Cloudflare tunnel (same as `npm run start:tunnel`) |

Example: `PORT=8080 ADMIN_KEY=mysecret npm run start:tunnel`

Game state lives in memory only. Restarting the server starts a fresh game and players have to rejoin (their old card is not kept).

Limits: up to 200 players, names up to 24 characters, one card per name.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Phone cannot open the link | Check the phone is on the same Wi-Fi as the laptop. Turn off mobile data VPNs. Try the internet option |
| Works on laptop, not on phones, same Wi-Fi | Router "AP/client isolation" or a guest network blocks device-to-device traffic. Use the internet option |
| Link opens but never connects | The laptop firewall may block Node. On macOS allow incoming connections for `node` when asked (System Settings → Network → Firewall) |
| Several IPs are printed | Use the one that matches your Wi-Fi (usually `192.168.x.x` or `10.x.x.x`) |
| "cloudflared is not installed" | Install it (see above), then run `npm run start:tunnel` again |
| Tunnel link does not load | Wait 10-20 seconds after it appears, or restart the tunnel |
| "Geçersiz admin anahtarı" | You opened `/admin` without the `?key=...` part. Use the full link from the console |
| Port already in use | Use another port: `PORT=3001 npm start` |
| A player lost their card (new phone, cleared browser data) | They will see "this name is taken". The host clicks **×** next to their name on the admin page, then they join again and get a new card (only sensible before numbers are drawn) |
| Only the Wi-Fi QR code is shown, no internet one | The server only knows tunnels it started itself. Use `npm run start:tunnel`, or paste your Cloudflare link into the admin lobby, or set `PUBLIC_URL` |
| Wi-Fi QR code shows the wrong address | The laptop has several network addresses; pick the tab whose address matches your Wi-Fi (usually `192.168.x.x`) |

## Rules reference

Standard card: 3 rows × 9 columns, 5 numbers per row, 15 numbers in total from 1 to 90. Column 1 has 1-9, column 2 has 10-19, and so on up to column 9 with 80-90.

1. **Çinko 1**: the first player to complete one full row (5 numbers).
2. **Çinko 2**: the first player to complete two rows.
3. **Tombala**: the first player to complete all three rows (15 numbers). The game ends.

If several players have the row at the same time, the **first valid claim** wins. The server decides the order. A false claim does not penalize the player.

## Development

```sh
npm install
npm test        # unit + integration tests (node:test, no extra tooling)
npm start       # run the server
```

| Path | Purpose |
| --- | --- |
| `src/card.js` | Card generation and row-completion check |
| `src/game.js` | Game state, draws, claims, stages |
| `src/app.js` | Express + WebSocket server (`createApp`, importable for tests) |
| `src/tunnel.js` | Starts `cloudflared` and reads the public URL |
| `src/server.js` | Entry point: config, startup messages |
| `public/index.html` | Player page |
| `public/admin.html` | Admin page (draw, board, join QR window) |
| `public/i18n.js` | Turkish / English texts and language switch |
| `public/roll.js` | Rolling-number animation shared by both pages |
| `test/` | Tests for cards, game rules, server protocol and tunnel |

More detail on how the pieces talk to each other is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

'use strict';

const http = require('http');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');
const { Game } = require('./game');

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || crypto.randomBytes(3).toString('hex');

const game = new Game();
const app = express();
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'admin.html')));

const lanUrls = () => Object.values(os.networkInterfaces()).flat()
  .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => `http://${i.address}:${PORT}`);
app.get('/api/info', (_req, res) => res.json({ urls: lanUrls() }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));

function broadcast() {
  const state = game.publicState();
  for (const ws of wss.clients) {
    if (ws.role === 'admin') send(ws, { type: 'state', state, players: [...game.players.values()].map((p) => p.name) });
    else if (ws.role === 'player') send(ws, { type: 'state', state });
  }
}

wss.on('connection', (ws) => {
  ws.role = null;
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'join') {
      const id = String(msg.id || '').slice(0, 64);
      const name = String(msg.name || '').trim().slice(0, 24);
      if (!id || !name) return send(ws, { type: 'error', error: 'name-required' });
      ws.role = 'player';
      ws.playerId = id;
      const p = game.join(id, name);
      send(ws, { type: 'card', card: p.card, gameId: game.gameId });
      return broadcast();
    }

    if (msg.type === 'admin') {
      if (msg.key !== ADMIN_KEY) return send(ws, { type: 'error', error: 'bad-key' });
      ws.role = 'admin';
      return broadcast();
    }

    if (msg.type === 'claim' && ws.role === 'player') {
      const result = game.claim(ws.playerId);
      send(ws, { type: 'claimResult', ...result });
      if (result.ok) broadcast();
      return;
    }

    if (ws.role === 'admin') {
      if (msg.type === 'draw') game.draw();
      else if (msg.type === 'reset') {
        game.reset();
        for (const c of wss.clients) {
          const p = c.role === 'player' && game.players.get(c.playerId);
          if (p) send(c, { type: 'card', card: p.card, gameId: game.gameId });
        }
      } else return;
      broadcast();
    }
  });
  ws.on('close', broadcast);
});

server.listen(PORT, () => {
  const urls = lanUrls();
  console.log('\nTombala is running!\n');
  console.log('Players (same Wi-Fi):');
  (urls.length ? urls : [`http://localhost:${PORT}`]).forEach((u) => console.log(`  ${u}`));
  console.log(`\nAdmin (laptop):\n  http://localhost:${PORT}/admin?key=${ADMIN_KEY}\n`);
  console.log('Outside the LAN: run `cloudflared tunnel --url http://localhost:' + PORT + '`\n');
});

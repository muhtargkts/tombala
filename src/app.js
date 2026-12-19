'use strict';

const http = require('http');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { Game } = require('./game');

const MAX_PLAYERS = 200;
const MAX_BAD_KEYS = 5;

function lanUrls(port) {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => `http://${i.address}:${port}`);
}

/** Returns the origin of an http(s) URL, or null if it is not a usable public URL. */
function normalizePublicUrl(input) {
  try {
    const u = new URL(String(input).trim());
    if (!['http:', 'https:'].includes(u.protocol) || String(input).length > 200) return null;
    return u.origin;
  } catch { return null; }
}

function keysMatch(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * Builds the HTTP + WebSocket server without starting it.
 * `state.tunnelUrl` can be set later by the tunnel helper.
 */
function createApp({ adminKey, port = 3000, game = new Game(), publicUrl = null } = {}) {
  const state = { tunnelUrl: publicUrl ? normalizePublicUrl(publicUrl) : null };
  const app = express();
  app.disable('x-powered-by');
  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));
  app.get('/admin', (_req, res) => res.sendFile(path.join(publicDir, 'admin.html')));
  app.get('/api/info', (_req, res) => res.json({ urls: lanUrls(port), tunnelUrl: state.tunnelUrl }));
  // QR codes only for this server's own join links (not an open QR generator).
  app.get('/api/qr', async (req, res) => {
    const u = String(req.query.u || '');
    const allowed = [...lanUrls(port), state.tunnelUrl, `http://localhost:${port}`].filter(Boolean);
    if (!allowed.includes(u)) return res.status(400).send('unknown url');
    res.type('image/svg+xml').send(await QRCode.toString(u, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }));
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

  const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));

  // Marks change on every tap; coalesce so 100 phones don't trigger 100 full broadcasts.
  let marksTimer = null;
  function scheduleBroadcast() {
    if (marksTimer) return;
    marksTimer = setTimeout(() => { marksTimer = null; broadcast(); }, 250);
    marksTimer.unref();
  }

  function broadcast() {
    const pub = game.publicState();
    const players = [...game.players.values()].map((p) => ({ id: p.id, name: p.name }));
    for (const ws of wss.clients) {
      if (ws.role === 'admin') send(ws, { type: 'state', state: pub, players });
      else if (ws.role === 'player') send(ws, { type: 'state', state: pub });
    }
  }

  wss.on('connection', (ws) => {
    ws.role = null;
    ws.badKeys = 0;
    ws.on('error', () => ws.terminate()); // e.g. oversized payload: drop the client, never crash the server
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'join') {
        const id = String(msg.id || '').slice(0, 64);
        const name = String(msg.name || '').trim().slice(0, 24);
        if (!id || !name) return send(ws, { type: 'error', error: 'name-required' });
        if (!game.players.has(id) && game.players.size >= MAX_PLAYERS) {
          return send(ws, { type: 'error', error: 'game-full' });
        }
        const p = game.join(id, name);
        if (!p) return send(ws, { type: 'error', error: 'name-taken' });
        ws.role = 'player';
        ws.playerId = id;
        send(ws, { type: 'card', card: p.card, gameId: game.gameId });
        return broadcast();
      }

      if (msg.type === 'admin') {
        if (!keysMatch(msg.key, adminKey)) {
          send(ws, { type: 'error', error: 'bad-key' });
          if (++ws.badKeys >= MAX_BAD_KEYS) ws.close();
          return;
        }
        ws.role = 'admin';
        return broadcast();
      }

      if (msg.type === 'publicUrl' && ws.role === 'admin') {
        const url = msg.url ? normalizePublicUrl(msg.url) : null;
        if (msg.url && !url) return send(ws, { type: 'error', error: 'bad-url' });
        state.tunnelUrl = url;
        return send(ws, { type: 'publicUrl', url });
      }

      if (msg.type === 'regenerate' && ws.role === 'player') {
        const result = game.regenerate(ws.playerId);
        if (result.ok) send(ws, { type: 'card', card: result.card, gameId: game.gameId, regenerated: true });
        else send(ws, { type: 'error', error: result.reason });
        return;
      }

      if (msg.type === 'marks' && ws.role === 'player') {
        if (game.setMarks(ws.playerId, Array.isArray(msg.marks) ? msg.marks.slice(0, 15) : null)) scheduleBroadcast();
        return;
      }

      if (msg.type === 'claim' && ws.role === 'player') {
        const result = game.claim(ws.playerId);
        send(ws, { type: 'claimResult', ...result });
        if (result.ok) broadcast();
        return;
      }

      if (ws.role === 'admin') {
        if (msg.type === 'draw') game.draw();
        else if (msg.type === 'remove') {
          const id = String(msg.id || '');
          if (!game.remove(id)) return;
          for (const c of wss.clients) {
            if (c.role === 'player' && c.playerId === id) { send(c, { type: 'removed' }); c.role = null; }
          }
        } else if (msg.type === 'reset') {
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

  return { app, server, wss, game, state };
}

module.exports = { normalizePublicUrl, createApp, lanUrls, keysMatch, MAX_PLAYERS, MAX_BAD_KEYS };

'use strict';

const http = require('http');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');
const { Game } = require('./game');

const MAX_PLAYERS = 200;
const MAX_BAD_KEYS = 5;

function lanUrls(port) {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => `http://${i.address}:${port}`);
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
function createApp({ adminKey, port = 3000, game = new Game() } = {}) {
  const state = { tunnelUrl: null };
  const app = express();
  app.disable('x-powered-by');
  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));
  app.get('/admin', (_req, res) => res.sendFile(path.join(publicDir, 'admin.html')));
  app.get('/api/info', (_req, res) => res.json({ urls: lanUrls(port), tunnelUrl: state.tunnelUrl }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

  const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));

  function broadcast() {
    const pub = game.publicState();
    const players = [...game.players.values()].map((p) => p.name);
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
        ws.role = 'player';
        ws.playerId = id;
        const p = game.join(id, name);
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

  return { app, server, wss, game, state };
}

module.exports = { createApp, lanUrls, keysMatch, MAX_PLAYERS, MAX_BAD_KEYS };

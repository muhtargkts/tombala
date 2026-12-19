'use strict';
const test = require('node:test');
const assert = require('node:assert');
const WebSocket = require('ws');
const { createApp, normalizePublicUrl, MAX_PLAYERS } = require('../src/app');
const { completedRows } = require('../src/card');

const KEY = 'secret-key';

async function setup() {
  const ctx = createApp({ adminKey: KEY });
  await new Promise((r) => ctx.server.listen(0, r));
  const port = ctx.server.address().port;
  ctx.port = port;
  ctx.close = () => new Promise((r) => { for (const c of ctx.wss.clients) c.terminate(); ctx.server.close(r); });
  return ctx;
}

/** WebSocket client that records messages and lets tests wait for one. */
function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const inbox = [];
  const waiters = [];
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    const i = waiters.findIndex((w) => w.pred(m));
    if (i >= 0) waiters.splice(i, 1)[0].resolve(m); else inbox.push(m);
  });
  const c = {
    ws,
    open: () => new Promise((r) => ws.on('open', r)),
    send: (m) => ws.send(JSON.stringify(m)),
    next: (pred) => {
      const i = inbox.findIndex(pred);
      if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('timeout waiting for message')), 2000);
        waiters.push({ pred, resolve: (m) => { clearTimeout(t); resolve(m); } });
      });
    },
    type: (t) => c.next((m) => m.type === t),
  };
  return c;
}

async function join(port, id, name) {
  const c = client(port);
  await c.open();
  c.send({ type: 'join', id, name });
  c.card = (await c.type('card')).card;
  return c;
}

async function admin(port, key = KEY) {
  const c = client(port);
  await c.open();
  c.send({ type: 'admin', key });
  return c;
}

test('player joins and receives a valid card; rejoin keeps the same card', async () => {
  const s = await setup();
  const a = await join(s.port, 'p1', 'Ayse');
  assert.strictEqual(a.card.length, 3);
  a.ws.close();
  const b = await join(s.port, 'p1', 'Ayse');
  assert.deepStrictEqual(b.card, a.card);
  assert.strictEqual(s.game.players.size, 1);
  await s.close();
});

test('join requires a name and id', async () => {
  const s = await setup();
  const c = client(s.port);
  await c.open();
  c.send({ type: 'join', id: 'x', name: '   ' });
  assert.strictEqual((await c.type('error')).error, 'name-required');
  await s.close();
});

test('names are trimmed and capped at 24 chars', async () => {
  const s = await setup();
  await join(s.port, 'p1', '  ' + 'x'.repeat(50));
  assert.strictEqual(s.game.players.get('p1').name.length, 24);
  await s.close();
});

test('wrong admin key is rejected and cannot draw; connection closes after repeated failures', async () => {
  const s = await setup();
  const bad = await admin(s.port, 'nope');
  assert.strictEqual((await bad.type('error')).error, 'bad-key');
  bad.send({ type: 'draw' });
  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual(s.game.drawn.length, 0);
  const closed = new Promise((r) => bad.ws.on('close', r));
  for (let i = 0; i < 5; i++) bad.send({ type: 'admin', key: 'nope' });
  await closed;
  await s.close();
});

test('players cannot draw or reset', async () => {
  const s = await setup();
  const p = await join(s.port, 'p1', 'Ayse');
  p.send({ type: 'draw' });
  p.send({ type: 'reset' });
  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual(s.game.drawn.length, 0);
  await s.close();
});

test('admin draw is broadcast to players and admin', async () => {
  const s = await setup();
  const p = await join(s.port, 'p1', 'Ayse');
  const a = await admin(s.port);
  await a.type('state');
  a.send({ type: 'draw' });
  const ps = await p.next((m) => m.type === 'state' && m.state.drawn.length === 1);
  const as = await a.next((m) => m.type === 'state' && m.state.drawn.length === 1);
  assert.deepStrictEqual(ps.state.drawn, as.state.drawn);
  assert.deepStrictEqual(as.players, [{ id: 'p1', name: 'Ayse' }]);
  assert.strictEqual(ps.players, undefined); // players do not get the roster
  await s.close();
});

test('false claim is rejected, valid claim wins the stage and is broadcast', async () => {
  const s = await setup();
  const p = await join(s.port, 'p1', 'Ayse');
  const q = await join(s.port, 'p2', 'Mehmet');
  p.send({ type: 'claim' });
  const bad = await p.type('claimResult');
  assert.strictEqual(bad.ok, false);
  assert.strictEqual(s.game.stage, 1);

  s.game.drawn.push(...p.card[0].filter((n) => n !== null)); // simulate draws
  p.send({ type: 'claim' });
  const good = await p.type('claimResult');
  assert.strictEqual(good.ok, true);
  assert.strictEqual(good.win.label, 'Çinko 1');
  const seen = await q.next((m) => m.type === 'state' && m.state.winners.length === 1);
  assert.strictEqual(seen.state.stage, 2);
  assert.strictEqual(seen.state.winners[0].name, 'Ayse');
  await s.close();
});

test('full game over the wire ends at tombala', async () => {
  const s = await setup();
  const p = await join(s.port, 'p1', 'Ayse');
  for (let stage = 1; stage <= 3; stage++) {
    s.game.drawn.push(...p.card[stage - 1].filter((n) => n !== null && !s.game.drawn.includes(n)));
    p.send({ type: 'claim' });
    assert.strictEqual((await p.type('claimResult')).ok, true);
  }
  assert.strictEqual(completedRows(p.card, new Set(s.game.drawn)), 3);
  assert.strictEqual(s.game.stage, 4);
  p.send({ type: 'claim' });
  assert.strictEqual((await p.type('claimResult')).reason, 'game-over');
  await s.close();
});

test('reset gives every connected player a fresh card and clears the game', async () => {
  const s = await setup();
  const p = await join(s.port, 'p1', 'Ayse');
  const a = await admin(s.port);
  a.send({ type: 'draw' });
  await p.next((m) => m.type === 'state' && m.state.drawn.length === 1);
  const oldGame = s.game.gameId;
  a.send({ type: 'reset' });
  const fresh = await p.type('card');
  assert.notStrictEqual(fresh.gameId, oldGame);
  assert.strictEqual(s.game.drawn.length, 0);
  assert.strictEqual(s.game.stage, 1);
  await s.close();
});

test('garbage messages do not crash the server', async () => {
  const s = await setup();
  const c = client(s.port);
  await c.open();
  c.ws.send('not json');
  c.ws.send('null');
  c.ws.send(JSON.stringify({ type: 'claim' })); // not joined
  c.ws.send(JSON.stringify({ type: 'draw' }));
  const p = await join(s.port, 'p1', 'Ayse'); // server still works
  assert.ok(p.card);
  await s.close();
});

test('oversized messages are dropped by the server', async () => {
  const s = await setup();
  const c = client(s.port);
  await c.open();
  const closed = new Promise((r) => c.ws.on('close', r));
  c.ws.send('x'.repeat(10000));
  await closed;
  await s.close();
});

test('player cap is enforced for new players only', async () => {
  const s = await setup();
  for (let i = 0; i < MAX_PLAYERS; i++) s.game.join('p' + i, 'n' + i);
  const extra = client(s.port);
  await extra.open();
  extra.send({ type: 'join', id: 'late', name: 'Late' });
  assert.strictEqual((await extra.type('error')).error, 'game-full');
  const existing = await join(s.port, 'p0', 'n0'); // returning player still allowed
  assert.ok(existing.card);
  await s.close();
});

test('/api/info exposes LAN urls and tunnel url; admin page is served', async () => {
  const s = await setup();
  s.state.tunnelUrl = 'https://x.trycloudflare.com';
  const info = await (await fetch(`http://localhost:${s.port}/api/info`)).json();
  assert.strictEqual(info.tunnelUrl, 'https://x.trycloudflare.com');
  assert.ok(Array.isArray(info.urls));
  assert.strictEqual((await fetch(`http://localhost:${s.port}/admin`)).status, 200);
  assert.strictEqual((await fetch(`http://localhost:${s.port}/`)).status, 200);
  await s.close();
});

test('one person, one card: a second device cannot take a name that is already in use', async () => {
  const s = await setup();
  await join(s.port, 'phone-1', 'Ayse');
  const other = client(s.port);
  await other.open();
  other.send({ type: 'join', id: 'phone-2', name: '  ayse ' }); // same name, different case/spaces
  assert.strictEqual((await other.type('error')).error, 'name-taken');
  assert.strictEqual(s.game.players.size, 1);
  await s.close();
});

test('regenerate gives a new card before the game starts and keeps one card per player', async () => {
  const s = await setup();
  const p = await join(s.port, 'p1', 'Ayse');
  const before = JSON.stringify(p.card);
  let changed = false;
  for (let i = 0; i < 5 && !changed; i++) {
    p.send({ type: 'regenerate' });
    const m = await p.type('card');
    assert.strictEqual(m.regenerated, true);
    assert.strictEqual(JSON.stringify(s.game.players.get('p1').card), JSON.stringify(m.card));
    changed = JSON.stringify(m.card) !== before;
  }
  assert.ok(changed);
  assert.strictEqual(s.game.players.size, 1);
  await s.close();
});

test('regenerate is refused once the first number is drawn, and works again after reset', async () => {
  const s = await setup();
  const p = await join(s.port, 'p1', 'Ayse');
  const a = await admin(s.port);
  a.send({ type: 'draw' });
  await p.next((m) => m.type === 'state' && m.state.drawn.length === 1);
  const cardNow = JSON.stringify(s.game.players.get('p1').card);
  p.send({ type: 'regenerate' });
  assert.strictEqual((await p.type('error')).error, 'game-started');
  assert.strictEqual(JSON.stringify(s.game.players.get('p1').card), cardNow);

  a.send({ type: 'reset' });
  await p.type('card');
  p.send({ type: 'regenerate' });
  assert.strictEqual((await p.type('card')).regenerated, true);
  await s.close();
});

test('admin can remove a player, which frees the name', async () => {
  const s = await setup();
  const p = await join(s.port, 'p1', 'Ayse');
  const a = await admin(s.port);
  a.send({ type: 'remove', id: 'p1' });
  await p.type('removed');
  assert.strictEqual(s.game.players.size, 0);
  const again = await join(s.port, 'p2', 'Ayse'); // name is free again
  assert.ok(again.card);
  // players cannot remove others
  again.send({ type: 'remove', id: 'p2' });
  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual(s.game.players.size, 1);
  await s.close();
});

test('/api/qr returns an SVG only for this server\'s own join links', async () => {
  const s = await setup();
  s.state.tunnelUrl = 'https://x.trycloudflare.com';
  const ok = await fetch(`http://localhost:${s.port}/api/qr?u=${encodeURIComponent(s.state.tunnelUrl)}`);
  assert.strictEqual(ok.status, 200);
  assert.match(ok.headers.get('content-type'), /svg/);
  assert.match(await ok.text(), /<svg/);
  const bad = await fetch(`http://localhost:${s.port}/api/qr?u=${encodeURIComponent('https://evil.example')}`);
  assert.strictEqual(bad.status, 400);
  await s.close();
});

test('normalizePublicUrl accepts http(s) origins only', () => {
  assert.strictEqual(normalizePublicUrl(' https://a-b.trycloudflare.com/some/path?x=1 '), 'https://a-b.trycloudflare.com');
  assert.strictEqual(normalizePublicUrl('javascript:alert(1)'), null);
  assert.strictEqual(normalizePublicUrl('not a url'), null);
  assert.strictEqual(normalizePublicUrl('ftp://x.com'), null);
});

test('admin can set the public (Cloudflare) URL manually; it then appears in /api/info and gets a QR', async () => {
  const s = await setup();
  const a = await admin(s.port);
  a.send({ type: 'publicUrl', url: 'https://my-own.trycloudflare.com/' });
  assert.strictEqual((await a.type('publicUrl')).url, 'https://my-own.trycloudflare.com');
  const info = await (await fetch(`http://localhost:${s.port}/api/info`)).json();
  assert.strictEqual(info.tunnelUrl, 'https://my-own.trycloudflare.com');
  assert.strictEqual((await fetch(`http://localhost:${s.port}/api/qr?u=${encodeURIComponent(info.tunnelUrl)}`)).status, 200);
  a.send({ type: 'publicUrl', url: 'javascript:alert(1)' });
  assert.strictEqual((await a.type('error')).error, 'bad-url');
  assert.strictEqual(s.state.tunnelUrl, 'https://my-own.trycloudflare.com');
  await s.close();
});

test('players cannot set the public URL; PUBLIC_URL option is used at startup', async () => {
  const ctx = createApp({ adminKey: KEY, publicUrl: 'https://preset.example.com/x' });
  assert.strictEqual(ctx.state.tunnelUrl, 'https://preset.example.com');
  await new Promise((r) => ctx.server.listen(0, r));
  const port = ctx.server.address().port;
  const p = await join(port, 'p1', 'Ayse');
  p.send({ type: 'publicUrl', url: 'https://evil.example.com' });
  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual(ctx.state.tunnelUrl, 'https://preset.example.com');
  for (const c of ctx.wss.clients) c.terminate();
  await new Promise((r) => ctx.server.close(r));
});

test('marks sent by a phone show up in everyone\'s leaderboard (no ids leaked)', async () => {
  const s = await setup();
  const p = await join(s.port, 'secret-1', 'Ayse');
  const q = await join(s.port, 'secret-2', 'Mehmet');
  const own = p.card[0].filter((n) => n !== null);
  s.game.drawn.push(...own.slice(0, 3));
  p.send({ type: 'marks', marks: own });
  const m = await q.next((x) => x.type === 'state' && x.state.leaderboard.some((e) => e.name === 'Ayse' && e.marked === 3));
  const ayse = m.state.leaderboard.find((e) => e.name === 'Ayse');
  assert.strictEqual(ayse.marked, 3);
  assert.strictEqual(ayse.wrong, 2);
  assert.strictEqual(ayse.rank, 1);
  assert.ok(!JSON.stringify(m).includes('secret-'));
  await s.close();
});

test('marks from non-players are ignored and bad payloads do not crash', async () => {
  const s = await setup();
  const c = client(s.port);
  await c.open();
  c.send({ type: 'marks', marks: [1, 2, 3] });
  const p = await join(s.port, 'p1', 'Ayse');
  p.send({ type: 'marks', marks: 'nope' });
  p.send({ type: 'marks', marks: [{}, [], -5, 9999] });
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual(s.game.players.get('p1').marks.size, 0);
  await s.close();
});

test('a reconnecting phone can restore its marks', async () => {
  const s = await setup();
  const p = await join(s.port, 'p1', 'Ayse');
  const own = p.card[1].filter((n) => n !== null);
  p.send({ type: 'marks', marks: own });
  await new Promise((r) => setTimeout(r, 400));
  p.ws.close();
  const p2 = await join(s.port, 'p1', 'Ayse');
  p2.send({ type: 'marks', marks: own.slice(0, 2) });
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual(s.game.players.get('p1').marks.size, 2);
  await s.close();
});

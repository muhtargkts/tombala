'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { generateCard, completedRows, columnRange } = require('../src/card');
const { Game } = require('../src/game');

test('generated cards follow tombala rules', () => {
  for (let i = 0; i < 500; i++) {
    const card = generateCard();
    assert.strictEqual(card.length, 3);
    const all = [];
    card.forEach((row) => {
      assert.strictEqual(row.length, 9);
      assert.strictEqual(row.filter((n) => n !== null).length, 5);
      all.push(...row.filter((n) => n !== null));
    });
    assert.strictEqual(new Set(all).size, 15);
    for (let c = 0; c < 9; c++) {
      const [lo, hi] = columnRange(c);
      const col = card.map((r) => r[c]).filter((n) => n !== null);
      assert.ok(col.length >= 1);
      col.forEach((n) => assert.ok(n >= lo && n <= hi));
      assert.deepStrictEqual(col, [...col].sort((a, b) => a - b));
    }
  }
});

test('draw never repeats and stops at 90', () => {
  const g = new Game();
  g.stage = 1;
  const seen = new Set();
  for (let i = 0; i < 90; i++) { const n = g.draw(); assert.ok(!seen.has(n)); seen.add(n); }
  assert.strictEqual(g.draw(), null);
});

test('cinko 1, cinko 2, tombala flow with first-claim-wins', () => {
  const g = new Game();
  const p = g.join('a', 'Ayse');
  g.join('b', 'Mehmet');
  assert.strictEqual(g.claim('a').ok, false); // nothing drawn

  const rows = p.card.map((r) => r.filter((n) => n !== null));
  g.drawn.push(...rows[0]);
  assert.strictEqual(g.claim('a').win.label, 'Çinko 1');
  assert.strictEqual(g.stage, 2);
  assert.strictEqual(g.claim('a').ok, false); // only 1 row for cinko 2

  g.drawn.push(...rows[1]);
  assert.strictEqual(g.claim('a').win.label, 'Çinko 2');
  g.drawn.push(...rows[2]);
  assert.strictEqual(g.claim('a').win.label, 'Tombala');
  assert.strictEqual(g.stage, 4);
  assert.strictEqual(g.claim('b').reason, 'game-over');
  assert.strictEqual(completedRows(p.card, new Set(g.drawn)), 3);
});

test('reset regenerates cards and clears progress', () => {
  const g = new Game();
  const p = g.join('a', 'Ayse');
  g.draw();
  const old = g.gameId;
  g.reset();
  assert.strictEqual(g.drawn.length, 0);
  assert.strictEqual(g.stage, 1);
  assert.ok(g.players.get('a') === p);
  assert.notStrictEqual(g.gameId, old);
});

test('claiming cinko 2 is impossible with only one row, even while stage 1 is won by someone else', () => {
  const g = new Game();
  const a = g.join('a', 'A');
  const b = g.join('b', 'B');
  g.drawn.push(...a.card[0].filter((n) => n !== null));
  g.claim('a'); // A wins cinko 1
  g.drawn.push(...b.card[0].filter((n) => n !== null));
  assert.strictEqual(g.claim('b').ok, false); // B has 1 row, needs 2
  g.drawn.push(...b.card[1].filter((n) => n !== null));
  assert.strictEqual(g.claim('b').win.label, 'Çinko 2');
});

test('unknown player cannot claim', () => {
  assert.strictEqual(new Game().claim('ghost').reason, 'unknown-player');
});

test('draw is blocked after game over', () => {
  const g = new Game();
  g.stage = 4;
  assert.strictEqual(g.draw(), null);
});

test('rejoining with a new name renames but keeps the card', () => {
  const g = new Game();
  const card = g.join('a', 'Old').card;
  const p = g.join('a', 'New');
  assert.strictEqual(p.name, 'New');
  assert.strictEqual(p.card, card);
});

test('names are unique per player, ignoring case and extra spaces (Turkish aware)', () => {
  const g = new Game();
  assert.ok(g.join('a', 'Işık'));
  assert.strictEqual(g.join('b', '  ışık '), null);
  assert.strictEqual(g.join('b', 'Ali') && g.join('b', 'Işık'), null); // cannot rename onto a taken name
  assert.strictEqual(g.players.size, 2);
  assert.ok(g.join('a', 'Işık')); // same player reconnecting is fine
});

test('regenerate only before the first draw, and removal frees the name', () => {
  const g = new Game();
  g.join('a', 'Ayse');
  assert.strictEqual(g.regenerate('a').ok, true);
  assert.strictEqual(g.regenerate('ghost').reason, 'unknown-player');
  g.draw();
  assert.strictEqual(g.regenerate('a').reason, 'game-started');
  assert.strictEqual(g.remove('a'), true);
  assert.ok(g.join('b', 'Ayse'));
});

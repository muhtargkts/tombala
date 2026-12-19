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

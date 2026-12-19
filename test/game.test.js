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

const nums = (row) => row.filter((n) => n !== null);

test('setMarks keeps only numbers on the player\'s own card', () => {
  const g = new Game();
  const p = g.join('a', 'A');
  const own = nums(p.card[0]);
  const foreign = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]
    .filter((n) => !p.card.flat().includes(n))[0];
  assert.ok(g.setMarks('a', [...own, foreign, 'x', 1.5, null]));
  assert.deepStrictEqual([...p.marks].sort((x, y) => x - y), [...own].sort((x, y) => x - y));
  assert.strictEqual(g.setMarks('ghost', []), false);
  assert.strictEqual(g.setMarks('a', 'nope'), false);
});

// Fixed cards with disjoint numbers so the ranking test is deterministic.
const fixedCard = (base) => [0, 1, 2].map((r) => [...Array.from({ length: 5 }, (_, i) => base + r * 10 + i), null, null, null, null]);

test('leaderboard ranks by correctly marked numbers; wrong marks do not count', () => {
  const g = new Game();
  const a = g.join('a', 'Ayse'); a.card = fixedCard(1);
  const b = g.join('b', 'Mehmet'); b.card = fixedCard(31);
  const c = g.join('c', 'Cem'); c.card = fixedCard(61);
  g.drawn.push(...nums(a.card[0]), ...nums(b.card[0]).slice(0, 2));
  g.setMarks('a', nums(a.card[0]));                       // 5 correct
  g.setMarks('b', nums(b.card[0]));                       // 2 correct, 3 marked but not drawn
  g.setMarks('c', []);
  const lb = g.leaderboard();
  assert.deepStrictEqual(lb.map((e) => e.name), ['Ayse', 'Mehmet', 'Cem']);
  assert.strictEqual(lb[0].marked, 5);
  assert.strictEqual(lb[0].rows, 1);
  assert.strictEqual(lb[0].remaining, 0);
  assert.strictEqual(lb[1].marked, 2);
  assert.strictEqual(lb[1].wrong, 3);
  assert.strictEqual(lb[1].remaining, 3);
  assert.deepStrictEqual(lb.map((e) => e.rank), [1, 2, 3]);
});

test('remaining counts the numbers still needed for the current prize', () => {
  const g = new Game();
  const a = g.join('a', 'A');
  g.drawn.push(...nums(a.card[0]), ...nums(a.card[1]).slice(0, 3));
  g.setMarks('a', [...nums(a.card[0]), ...nums(a.card[1]).slice(0, 3)]);
  assert.strictEqual(g.leaderboard()[0].remaining, 0); // stage 1: one row done
  g.claim('a');                                        // now stage 2
  assert.strictEqual(g.leaderboard()[0].remaining, 2); // second row needs 2 more
  g.stage = 4;
  assert.strictEqual(g.leaderboard()[0].remaining, 0);
});

test('equal progress shares a rank; fewer remaining breaks a tie', () => {
  const g = new Game();
  g.join('a', 'A'); g.join('b', 'B'); g.join('c', 'C');
  assert.deepStrictEqual(g.leaderboard().map((e) => e.rank), [1, 1, 1]);
  const a = g.players.get('a');
  g.drawn.push(...nums(a.card[0]).slice(0, 4));
  g.setMarks('a', nums(a.card[0]).slice(0, 4));
  const lb = g.leaderboard();
  assert.strictEqual(lb[0].name, 'A');
  assert.deepStrictEqual(lb.map((e) => e.rank), [1, 2, 2]);
});

test('regenerate and reset clear marks; public state has no player ids', () => {
  const g = new Game();
  const a = g.join('secret-id-123', 'A');
  g.setMarks('secret-id-123', nums(a.card[0]));
  g.regenerate('secret-id-123');
  assert.strictEqual(a.marks.size, 0);
  g.setMarks('secret-id-123', nums(a.card[0]));
  g.reset();
  assert.strictEqual(a.marks.size, 0);
  assert.ok(!JSON.stringify(g.publicState()).includes('secret-id-123'));
});

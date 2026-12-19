'use strict';

const { generateCard, completedRows } = require('./card');

// stage 1 = first cinko (1 row), 2 = second cinko (2 rows), 3 = tombala (3 rows), 4 = finished
const STAGE_NAMES = { 1: 'Çinko 1', 2: 'Çinko 2', 3: 'Tombala' };

class Game {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.players = new Map(); // id -> { id, name, card }
    this.reset();
  }

  reset() {
    this.gameId = Date.now().toString(36) + Math.floor(this.rng() * 1e6).toString(36);
    this.drawn = [];
    this.stage = 1;
    this.winners = []; // { stage, label, id, name }
    for (const p of this.players.values()) { p.card = generateCard(this.rng); p.marks = new Set(); }
  }

  static normalizeName(name) {
    return String(name).trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');
  }

  nameTaken(name, exceptId) {
    const key = Game.normalizeName(name);
    for (const p of this.players.values()) {
      if (p.id !== exceptId && Game.normalizeName(p.name) === key) return true;
    }
    return false;
  }

  /** The game counts as started once the first number is drawn. */
  get started() {
    return this.drawn.length > 0;
  }

  /**
   * Registers or reconnects a player. One person = one card: a name already used
   * by another player id is refused (returns null).
   */
  join(id, name) {
    if (this.nameTaken(name, id)) return null;
    let p = this.players.get(id);
    if (!p) {
      p = { id, name, card: generateCard(this.rng), marks: new Set() };
      this.players.set(id, p);
    } else {
      p.name = name;
    }
    return p;
  }

  /** Gives the player a different card. Only allowed before the first draw. */
  regenerate(id) {
    const p = this.players.get(id);
    if (!p) return { ok: false, reason: 'unknown-player' };
    if (this.started) return { ok: false, reason: 'game-started' };
    p.card = generateCard(this.rng);
    p.marks = new Set();
    return { ok: true, card: p.card };
  }

  /** Stores the numbers a player has tapped. Only numbers that are on their card are kept. */
  setMarks(id, nums) {
    const p = this.players.get(id);
    if (!p || !Array.isArray(nums)) return false;
    const onCard = new Set(p.card.flat().filter((n) => n !== null));
    p.marks = new Set(nums.filter((n) => Number.isInteger(n) && onCard.has(n)));
    return true;
  }

  /**
   * Ranking by correctly marked numbers (marked AND actually drawn).
   * Ties: fewer numbers still needed for the current prize ranks higher; equal on both = same rank.
   * Wrong marks (not drawn yet) are reported but do not count.
   */
  leaderboard() {
    const drawn = new Set(this.drawn);
    const list = [...this.players.values()].map((p) => {
      const perRow = p.card.map((row) => row.filter((n) => n !== null && p.marks.has(n) && drawn.has(n)).length);
      const need = this.stage > 3 ? 0
        : perRow.map((c) => 5 - c).sort((a, b) => a - b).slice(0, this.stage).reduce((a, b) => a + b, 0);
      return {
        name: p.name,
        marked: perRow.reduce((a, b) => a + b, 0),
        wrong: [...p.marks].filter((n) => !drawn.has(n)).length,
        rows: perRow.filter((c) => c === 5).length,
        remaining: need,
      };
    });
    list.sort((a, b) => b.marked - a.marked || a.remaining - b.remaining || a.name.localeCompare(b.name, 'tr'));
    list.forEach((e, i) => {
      const prev = list[i - 1];
      e.rank = prev && prev.marked === e.marked && prev.remaining === e.remaining ? prev.rank : i + 1;
    });
    return list;
  }

  /** Removes a player (frees their name). */
  remove(id) {
    return this.players.delete(id);
  }

  /** Draws a random undrawn number, or null if all 90 are out / game is over. */
  draw() {
    if (this.stage > 3 || this.drawn.length >= 90) return null;
    const left = [];
    for (let n = 1; n <= 90; n++) if (!this.drawn.includes(n)) left.push(n);
    const n = left[Math.floor(this.rng() * left.length)];
    this.drawn.push(n);
    return n;
  }

  /** A player claims the current stage. First valid claim wins. */
  claim(id) {
    const p = this.players.get(id);
    if (!p) return { ok: false, reason: 'unknown-player' };
    if (this.stage > 3) return { ok: false, reason: 'game-over' };
    const rows = completedRows(p.card, new Set(this.drawn));
    if (rows < this.stage) return { ok: false, reason: 'invalid', stage: this.stage };
    const win = { stage: this.stage, label: STAGE_NAMES[this.stage], id: p.id, name: p.name };
    this.winners.push(win);
    this.stage++;
    return { ok: true, win };
  }

  publicState() {
    return {
      gameId: this.gameId,
      drawn: this.drawn,
      stage: this.stage,
      stageLabel: STAGE_NAMES[this.stage] || null,
      winners: this.winners,
      playerCount: this.players.size,
      leaderboard: this.leaderboard(), // names and progress only, never player ids
    };
  }
}

module.exports = { Game, STAGE_NAMES };

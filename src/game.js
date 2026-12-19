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
    for (const p of this.players.values()) p.card = generateCard(this.rng);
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
      p = { id, name, card: generateCard(this.rng) };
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
    return { ok: true, card: p.card };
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
    };
  }
}

module.exports = { Game, STAGE_NAMES };

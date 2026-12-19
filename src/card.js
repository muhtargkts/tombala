'use strict';

// Standard Turkish tombala card: 3 rows x 9 columns, 5 numbers per row (15 total).
// Column c holds numbers from its decade: 1-9, 10-19, ... 80-90.

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function columnRange(c) {
  return [c === 0 ? 1 : c * 10, c === 8 ? 90 : c * 10 + 9];
}

/** Returns 3 rows of 9 cells; each cell is a number or null. */
function generateCard(rng = Math.random) {
  for (;;) {
    const rowCols = [0, 1, 2].map(() => shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8], rng).slice(0, 5));
    const perCol = Array(9).fill(0);
    rowCols.forEach((cols) => cols.forEach((c) => perCol[c]++));
    if (perCol.some((n) => n === 0)) continue; // every column needs at least one number

    const card = [Array(9).fill(null), Array(9).fill(null), Array(9).fill(null)];
    for (let c = 0; c < 9; c++) {
      const [lo, hi] = columnRange(c);
      const pool = [];
      for (let n = lo; n <= hi; n++) pool.push(n);
      const nums = shuffle(pool, rng).slice(0, perCol[c]).sort((a, b) => a - b);
      let i = 0;
      for (let r = 0; r < 3; r++) if (rowCols[r].includes(c)) card[r][c] = nums[i++];
    }
    return card;
  }
}

/** Number of rows whose 5 numbers have all been drawn. */
function completedRows(card, drawn) {
  return card.filter((row) => row.every((n) => n === null || drawn.has(n))).length;
}

module.exports = { generateCard, completedRows, columnRange };

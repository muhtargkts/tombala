'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load() {
  const ctx = { window: {}, performance, setTimeout, clearTimeout };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'roll.js'), 'utf8') + '\nthis.rollNumber = rollNumber;', ctx);
  return ctx.rollNumber;
}

function fakeEl() {
  const cls = new Set();
  return { textContent: '', offsetWidth: 0, classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), has: (c) => cls.has(c) }, cls };
}

test('rollNumber cycles numbers, then settles on the final number and calls done', async () => {
  const rollNumber = load();
  const el = fakeEl();
  const seen = new Set();
  let done = false;
  rollNumber(el, 42, () => { done = true; }, 300);
  assert.ok(el.cls.has('rolling'));
  const poll = setInterval(() => seen.add(el.textContent), 20);
  await new Promise((r) => setTimeout(r, 500));
  clearInterval(poll);
  assert.ok(done);
  assert.strictEqual(el.textContent, 42);
  assert.ok(!el.cls.has('rolling') && el.cls.has('pop'));
  assert.ok(seen.size > 1, 'shows changing numbers while rolling');
  [...seen].filter((n) => n !== 42 && n !== '').forEach((n) => assert.ok(n >= 1 && n <= 90));
});

test('a new roll cancels the previous one so only the latest number lands', async () => {
  const rollNumber = load();
  const el = fakeEl();
  const results = [];
  rollNumber(el, 7, () => results.push(7), 300);
  rollNumber(el, 9, () => results.push(9), 300);
  await new Promise((r) => setTimeout(r, 500));
  assert.deepStrictEqual(results, [9]);
  assert.strictEqual(el.textContent, 9);
});

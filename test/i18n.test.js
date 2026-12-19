'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { I18N } = require('../public/i18n.js');

const pub = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');

test('Turkish and English have exactly the same keys and no empty texts', () => {
  assert.deepStrictEqual(Object.keys(I18N.en).sort(), Object.keys(I18N.tr).sort());
  for (const lang of ['tr', 'en']) for (const [k, v] of Object.entries(I18N[lang])) assert.ok(v.length > 0, `${lang}.${k} is empty`);
});

test('placeholders like {name} match between languages', () => {
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const k of Object.keys(I18N.tr)) assert.strictEqual(ph(I18N.en[k]), ph(I18N.tr[k]), k);
});

test('every translation key used in the pages exists', () => {
  const used = new Set();
  for (const f of ['index.html', 'admin.html']) {
    const html = pub(f);
    for (const m of html.matchAll(/data-i18n(?:-ph|-title|-aria|-alt)?="([^"]+)"/g)) used.add(m[1]);
    for (const m of html.matchAll(/\bt\('([^']+)'/g)) used.add(m[1]);
  }
  used.delete('stage.'); // built dynamically: 'stage.' + n
  for (const k of used) assert.ok(k in I18N.tr, `missing key: ${k}`);
  for (const n of [1, 2, 3]) assert.ok(`stage.${n}` in I18N.tr);
});

test('pages no longer hardcode Turkish UI text outside the dictionary', () => {
  for (const f of ['index.html', 'admin.html']) {
    const code = pub(f).replace(/<!--[\s\S]*?-->/g, '');
    assert.ok(!/(Oyuna|Sayı Çek|oyuncu|Sıralama|Kartı değiştir)/.test(code), `${f} has hardcoded Turkish text`);
  }
});

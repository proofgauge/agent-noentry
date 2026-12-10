'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { S } = require('./helpers.js');

test('every rule has an id, kind, confidence and https provenance', () => {
  const seen = new Set();
  for (const r of S.PATH_RULES.concat(S.CONTENT_RULES)) {
    assert.ok(r.id && !seen.has(r.id), 'duplicate or missing id ' + r.id); seen.add(r.id);
    assert.ok(r.kind, r.id); assert.ok(['high', 'medium', 'low', 'none'].includes(r.confidence), r.id);
    assert.ok(Array.isArray(r.provenance) && r.provenance.length > 0, 'no provenance: ' + r.id);
    for (const u of r.provenance) assert.match(u, /^https:\/\//, r.id);
  }
});

test('every rule has a label in both languages', () => {
  for (const r of S.PATH_RULES.concat(S.CONTENT_RULES)) {
    assert.ok(Array.isArray(S.RULE_LABELS[r.id]) && S.RULE_LABELS[r.id][0] && S.RULE_LABELS[r.id][1], 'label missing for ' + r.id);
  }
});

test('i18n: ja and en have the same keys; disclaimer present once per language', () => {
  const ja = S.I18N.ja, en = S.I18N.en;
  assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());
  for (const d of [ja, en]) {
    assert.ok(Array.isArray(d.disclaimer) && d.disclaimer.length >= 4);
    const text = d.disclaimer.join(' ');
    assert.ok(/MIT/.test(text) && /LICENSE/.test(text));
    assert.ok(/xAI/.test(text) && /Anthropic/.test(text) && /OpenAI/.test(text));
  }
  assert.ok(/責任を負いません/.test(ja.disclaimer.join('')) && /現状のまま/.test(ja.disclaimer.join('')));
  assert.ok(/as is/i.test(en.disclaimer.join(' ')) && /liab/i.test(en.disclaimer.join(' ')));
});

test('no comparison wording in UI strings', () => {
  const all = JSON.stringify(S.I18N).toLowerCase();
  for (const w of ['better than', 'unlike ', 'competitor']) assert.ok(!all.includes(w), w);
});

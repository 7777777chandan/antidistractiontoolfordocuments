const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadSettings, saveSettings, DEFAULTS } = require('../src/settings');
const { validate } = require('../src/validate');

const good = { pages: 5, minutes: 10, feed: 'youtube' };

test('accepts the limits and rejects anything outside them', () => {
  assert.equal(validate(good).ok, true);
  assert.equal(validate({ ...good, pages: 1, minutes: 1 }).ok, true);
  assert.equal(validate({ ...good, pages: 500, minutes: 180 }).ok, true);
  for (const pages of [0, -1, 501, 1.5, NaN, null, '5']) {
    assert.match(validate({ ...good, pages }).error, /pages/i, String(pages));
  }
  for (const minutes of [0, 181, 2.5, NaN, undefined]) {
    assert.match(validate({ ...good, minutes }).error, /minutes/i, String(minutes));
  }
  assert.match(validate({ ...good, feed: 'toString' }).error, /feed/i);
});

test('settings survive a round trip; missing or damaged files give defaults', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rts-')), 'settings.json');
  assert.deepEqual(loadSettings(file), DEFAULTS);
  const saved = { ...DEFAULTS, pages: 7, lastPdf: '/a.pdf', positions: { '/a.pdf': 4 } };
  saveSettings(file, saved);
  assert.deepEqual(loadSettings(file), saved);
  for (const bad of ['{"pages":', 'null', '[]', '{"pages":-3,"positions":5}']) {
    fs.writeFileSync(file, bad);
    assert.deepEqual(loadSettings(file), DEFAULTS, bad);
  }
});

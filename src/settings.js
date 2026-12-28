const fs = require('node:fs');
const { validate } = require('./validate');

const DEFAULTS = { pages: 5, minutes: 10, feed: 'youtube', lastPdf: null, positions: {} };

function loadSettings(file) {
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    // First run, or a damaged file: either way the app starts with defaults.
  }
  if (!saved || typeof saved !== 'object' || !validate(saved).ok) return { ...DEFAULTS, positions: {} };
  return {
    pages: saved.pages,
    minutes: saved.minutes,
    feed: saved.feed,
    lastPdf: typeof saved.lastPdf === 'string' ? saved.lastPdf : null,
    positions: saved.positions && typeof saved.positions === 'object' ? saved.positions : {},
  };
}

function saveSettings(file, settings) {
  // Write beside and swap, so a crash cannot leave half a file.
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(settings, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}

module.exports = { DEFAULTS, loadSettings, saveSettings };

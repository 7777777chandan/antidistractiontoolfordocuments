const fs = require('node:fs');
const { FEEDS } = require('./feeds');

const DEFAULTS = { pages: 5, minutes: 10, feed: 'youtube', lastPdf: null, positions: {} };

const wholeBetween = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const isFeed = (feed) => typeof feed === 'string' && Object.hasOwn(FEEDS, feed);

function validate({ pages, minutes, feed }) {
  if (!wholeBetween(pages, 1, 500)) return { ok: false, error: 'Pages must be a whole number from 1 to 500.' };
  if (!wholeBetween(minutes, 1, 180)) return { ok: false, error: 'Minutes must be a whole number from 1 to 180.' };
  if (!isFeed(feed)) return { ok: false, error: 'Choose a video feed.' };
  return { ok: true };
}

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

module.exports = { DEFAULTS, validate, loadSettings, saveSettings };

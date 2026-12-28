// Copied from src/validate.js by scripts/build-extension.js. Edit it there.
import { FEEDS } from './feeds.js';

const wholeBetween = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

function validate({ pages, minutes, feed }) {
  if (!wholeBetween(pages, 1, 500)) return { ok: false, error: 'Pages must be a whole number from 1 to 500.' };
  if (!wholeBetween(minutes, 1, 180)) return { ok: false, error: 'Minutes must be a whole number from 1 to 180.' };
  if (typeof feed !== 'string' || !Object.hasOwn(FEEDS, feed)) return { ok: false, error: 'Choose a video feed.' };
  return { ok: true };
}

export { validate };

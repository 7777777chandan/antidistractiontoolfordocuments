const test = require('node:test');
const assert = require('node:assert/strict');
const { Session } = require('../src/session');

const make = (over = {}) =>
  new Session({ pages: 2, minutes: 1, totalPages: 20, currentPage: 1, ...over });

// Real time arrives in small ticks.
const run = (session, ms) => {
  for (let left = ms; left > 0; left -= 100) session.tick(Math.min(100, left));
};
const read = (session, ...pages) => {
  for (const page of pages) {
    session.showPage(page);
    run(session, 5000);
  }
};

test('a page counts after 5 seconds on screen, not before', () => {
  const s = make();
  run(s, 4900);
  assert.equal(s.snapshot().pagesRead, 0);
  run(s, 100);
  assert.equal(s.snapshot().pagesRead, 1);
});

test('flicking through pages counts nothing', () => {
  const s = make();
  for (let p = 1; p <= 10; p++) {
    s.showPage(p);
    run(s, 1000);
  }
  assert.equal(s.snapshot().pagesRead, 0);
});

test('returning to a counted page does not count again', () => {
  const s = make({ pages: 3 });
  read(s, 1, 2, 1);
  assert.equal(s.snapshot().pagesRead, 2);
});

test('timer end with pages done starts the video alone', () => {
  const s = make();
  read(s, 1, 2);
  assert.equal(s.phase, 'reading', 'early pages do not shorten the timer');
  run(s, 49900);
  assert.equal(s.phase, 'reading');
  run(s, 100);
  assert.equal(s.phase, 'video');
});

test('timer end with pages missing asks, and "start" starts it', () => {
  const s = make();
  run(s, 60000);
  assert.equal(s.phase, 'asking');
  s.answer(true);
  assert.equal(s.phase, 'video');
});

test('"keep reading" starts the video on the last page', () => {
  const s = make();
  run(s, 60000);
  s.answer(false);
  assert.equal(s.phase, 'finishing');
  run(s, 60000);
  assert.equal(s.phase, 'finishing', 'does not nag again');
  read(s, 2);
  assert.equal(s.phase, 'video');
});

test('finishing the pages while the question is open starts the video', () => {
  const s = make();
  run(s, 60000);
  read(s, 2);
  assert.equal(s.phase, 'video');
});

test('an answer is ignored when nothing was asked', () => {
  const s = make();
  s.answer(true);
  assert.equal(s.phase, 'reading');
});

test('after a video a full new round begins', () => {
  const s = make();
  read(s, 1, 2);
  run(s, 50000);
  s.videoFinished();
  assert.deepEqual(s.snapshot(), { phase: 'reading', pagesRead: 0, pagesNeeded: 2, msLeft: 60000, pageCounted: true });
  run(s, 6000);
  assert.equal(s.snapshot().pagesRead, 0, 'the page already counted earns nothing new');
});

test('time stands still during a video', () => {
  const s = make();
  run(s, 60000);
  s.answer(true);
  run(s, 30000);
  s.videoFinished();
  assert.equal(s.snapshot().msLeft, 60000);
});

test('one tick never counts for more than a second (laptop sleep)', () => {
  const s = make();
  s.tick(8 * 3600 * 1000);
  assert.equal(s.snapshot().msLeft, 59000);
  assert.equal(s.snapshot().pagesRead, 0);
});

test('a short PDF needs only the pages it has', () => {
  assert.equal(make({ pages: 10, totalPages: 3 }).snapshot().pagesNeeded, 3);
  assert.equal(make({ pages: 5, totalPages: 20, currentPage: 19 }).snapshot().pagesNeeded, 2);
});

test('a fully read PDF starts over', () => {
  const s = make({ pages: 2, totalPages: 2 });
  read(s, 1, 2);
  run(s, 50000);
  s.videoFinished();
  assert.equal(s.snapshot().pagesNeeded, 2);
  read(s, 1, 2);
  assert.equal(s.snapshot().pagesRead, 2);
});

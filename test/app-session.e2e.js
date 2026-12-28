const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { startApp, writePdf } = require('./app');
const { sleep, until, tempDir } = require('./helpers');

async function begin(options, { count = 12, ...form }) {
  const a = await startApp(options);
  await a.choose(writePdf(path.join(tempDir(), 'book.pdf'), count));
  await until(() => a.reader.getAttribute('#canvas', 'data-page'), 'PDF');
  await a.begin(form);
  await until(() => a.reader.isVisible('#end'), 'session');
  return a;
}
const asked = (a) => until(() => a.shield.isVisible('#answers'), 'the question');
const uncovered = (a) => until(async () => !(await a.covered()), 'the video');
const covered = (a) => until(a.covered, 'the cover');

test('pages done: the video starts by itself, then a new round begins', async () => {
  const a = await begin({}, { pages: 2, minutes: 1 });
  assert.equal(await a.covered(), true);
  assert.equal(await a.feed('isPlaying()'), 0);
  await sleep(400);
  await a.reader.keyboard.press('ArrowRight');
  await uncovered(a);
  assert.equal(await a.feed('current'), 0);
  await covered(a);
  assert.match(await a.title(), /0 of 2 pages read/);
  assert.equal(await a.feed('isPlaying()'), 0);
  await a.close();
});

test('pages missing: asks, and both answers do what they say', async () => {
  const a = await begin({}, { pages: 3, minutes: 1 });
  await asked(a);
  assert.match(await a.title(), /Start the video\?/);
  assert.equal(await a.covered(), true, 'nothing plays before the answer');
  await a.shield.click('#play');
  await uncovered(a);
  await covered(a);

  await asked(a);
  await a.shield.click('#keep');
  await until(async () => /3 pages to go/.test(await a.title()), 'finishing');
  for (let i = 0; i < 3; i++) {
    await a.reader.click('#next');
    await sleep(700);
  }
  await uncovered(a);
  assert.equal(await a.feed('current'), 1, 'the next video, not a repeat');
  await a.close();
});

test('nobody can move or touch the feed during a video', async () => {
  const a = await begin({ query: '?mode=keys' }, { pages: 3, minutes: 1 });
  await asked(a);
  await a.shield.click('#play');
  await uncovered(a);
  // Real window input, sent the way the operating system would: to whatever is on top.
  await a.app.evaluate(({ BrowserWindow, webContents }) => {
    const [top] = BrowserWindow.getAllWindows()[0].contentView.children.slice(-1);
    const at = { x: 200, y: 300 };
    top.webContents.sendInputEvent({ type: 'mouseWheel', ...at, deltaX: 0, deltaY: -2000 });
    top.webContents.sendInputEvent({ type: 'mouseDown', ...at, button: 'left', clickCount: 1 });
    top.webContents.sendInputEvent({ type: 'mouseUp', ...at, button: 'left', clickCount: 1 });
    // Keys sent straight to the feed, as if it had the focus.
    const feed = BrowserWindow.getAllWindows()[0].contentView.children[0].webContents;
    for (const keyCode of ['Down', 'PageDown', 'Space', 'End']) feed.sendInputEvent({ type: 'keyDown', keyCode });
  });
  await sleep(500);
  assert.equal(await a.feed('current'), 0);
  assert.equal(await a.feed('clicks'), 0);
  assert.equal(await a.feed('document.querySelector("#feed").scrollTop'), 0);
  await a.close();
});

test('ending mid-video stops the sound and returns to setup', async () => {
  const a = await begin({}, { pages: 3, minutes: 1 });
  await asked(a);
  await a.shield.click('#play');
  await uncovered(a);
  await a.reader.click('#end');
  await until(() => a.reader.isVisible('#start'), 'setup');
  assert.equal(await a.reader.isVisible('#end'), false);
  const silent = () => a.app.evaluate(({ BrowserWindow }) => {
    const [feed, shield] = BrowserWindow.getAllWindows()[0].contentView.children;
    return feed.webContents.isAudioMuted() && !feed.getVisible() && !shield.getVisible();
  });
  await until(silent, 'silence', 1500);
  await sleep(1500);
  assert.equal(await silent(), true, 'and it stays that way');
  await a.close();
});

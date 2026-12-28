const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startChrome } = require('./chrome');
const { sleep, until } = require('./helpers');

test('ordinary visits to the sites are left alone', async (t) => {
  const c = await startChrome({ mode: 'scroll' });
  t.after(() => c.close());
  const page = await c.context.newPage();
  await page.goto('https://www.youtube.com/shorts');
  await until(() => page.evaluate('isPlaying()'), 'the site playing as usual');
  await page.mouse.click(100, 200);
  await page.mouse.move(100, 300);
  await page.mouse.wheel(0, 900);
  await until(async () => (await page.evaluate('current')) > 0, 'scrolling as usual');
  assert.equal(await page.evaluate('clicks'), 1);
  assert.equal(await page.locator('#cover').count(), 0);
});

test('no video: closes the feed window and says what to do', async (t) => {
  const c = await startChrome({ count: 0, clock: { searchMs: 1000 } });
  t.after(() => c.close());
  await c.reader.click('#start');
  assert.match(await c.error(), /Choose a PDF first/);
  await c.choose();
  await c.reader.check('input[value=instagram]');
  await c.start({ pages: 1, minutes: 1 });
  await until(async () => /No video showed up on Instagram Reels.*signed in/.test(await c.error()), 'the message');
  await until(() => !c.feedPage(), 'the feed window to close');
  assert.equal(await c.reader.isVisible('#start'), true);
});

test('closing or ending cleans up, and the PDF comes back next time', async (t) => {
  let c = await startChrome();
  t.after(() => c.close());
  const { profile } = c;
  const before = await c.reader.evaluate(async () => (await chrome.windows.getCurrent()).width);

  let feed = await c.session({ pages: 3, minutes: 2 });
  await feed.close();
  await until(async () => /video window was closed/.test(await c.error()), 'the session to end');

  await c.start({ pages: 3, minutes: 2 });
  feed = await until(c.feedPage, 'a new feed window');
  await feed.click('#begin', { timeout: 10000 });
  await c.reader.click('#next');
  await c.reader.click('#next');
  await c.reader.click('#end');
  await until(() => !c.feedPage(), 'the feed window to close');
  assert.equal(await c.reader.isVisible('#start'), true);
  await until(async () => Math.abs((await c.reader.evaluate(async () => (await chrome.windows.getCurrent()).width)) - before) < 20, 'the old window size');

  await c.start({ pages: 3, minutes: 2 });
  await until(c.feedPage, 'a feed window');
  await sleep(500);
  await c.reader.close();
  await until(() => !c.feedPage(), 'the feed window to close with the reader');
  await c.close();

  c = await startChrome({ profile });
  await until(async () => (await c.reader.getAttribute('#canvas', 'data-page')) === '3', 'page 3 of the same PDF');
  assert.equal(await c.reader.textContent('#pdf-name'), 'book.pdf');
  assert.equal(await c.reader.inputValue('#pages'), '3');
});

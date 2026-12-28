const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startChrome, uncovered, covered } = require('./chrome');
const { sleep, until } = require('./helpers');

test('a whole round: covered, locked, one video, then the next one', async (t) => {
  const c = await startChrome({ mode: 'scroll', clock: { capMs: 4000 } });
  t.after(() => c.close());
  const feed = await c.session({ pages: 2, minutes: 1 });
  const tabMuted = () => c.reader.evaluate(async () => {
    const all = await chrome.windows.getAll({ populate: true });
    return all.find((w) => w.type === 'popup').tabs[0].mutedInfo.muted;
  });

  const split = await c.reader.evaluate(async () => {
    const all = await chrome.windows.getAll();
    const popup = all.find((w) => w.type === 'popup');
    const own = await chrome.windows.getCurrent();
    return { reader: own.width, feed: popup.width, right: popup.left >= own.left + own.width - 2 };
  });
  assert.ok(Math.abs(split.feed * 3 - split.reader) < 40, JSON.stringify(split));
  assert.equal(split.right, true, 'the feed is beside the PDF, not on top of it');
  assert.equal(await feed.evaluate('isPlaying()'), 0);
  assert.equal(await tabMuted(), true);

  await sleep(400);
  await c.reader.keyboard.press('ArrowRight');
  await uncovered(feed);
  assert.equal(await feed.evaluate('current'), 0);
  assert.equal(await feed.evaluate('document.querySelector("video").muted'), false, 'plays with sound');
  assert.equal(await tabMuted(), false);

  await feed.mouse.move(100, 300);
  await feed.mouse.wheel(0, 3000);
  await feed.mouse.click(100, 300);
  for (const key of ['ArrowDown', 'PageDown', 'End', ' ']) await feed.keyboard.press(key);
  await sleep(300);
  assert.equal(await feed.evaluate('current'), 0, 'nobody can scroll it');
  assert.equal(await feed.evaluate('document.querySelector("#feed").scrollTop'), 0);
  assert.equal(await feed.evaluate('clicks'), 0);

  await covered(feed);
  assert.equal(await feed.evaluate('isPlaying()'), 0);
  assert.match(await feed.textContent('#title'), /0 of 2 pages read/);
  await until(() => feed.isVisible('#answers'), 'the question');
  await feed.click('#play');
  await uncovered(feed);
  assert.equal(await feed.evaluate('current'), 1, 'the next video, not a repeat');
});

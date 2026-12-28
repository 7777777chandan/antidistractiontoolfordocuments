// Shared by feed-keys.e2e.js and feed-scroll.e2e.js, so the two can run side by side.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { feedHarness } = require('./feed-harness');
const { sleep } = require('./helpers');
module.exports = (mode) => {
  const h = feedHarness();
  before(h.start);
  after(h.stop);
  const { page, open, waitForVideo, playNext } = h;

  test(`${mode}: silent while held, then plays one video at a time`, async () => {
    await open(`?mode=${mode}`);
    assert.equal(await waitForVideo(), true);
    await sleep(500);
    assert.equal(await page('isPlaying()'), 0, 'held on load');

    assert.deepEqual(await playNext(), { result: 'finished', shown: 1 });
    assert.equal(await page('current'), 0, 'the first round plays the video already there');
    await sleep(500);
    assert.equal(await page('isPlaying()'), 0, 'held after a looping video ends');

    assert.deepEqual(await playNext(), { result: 'finished', shown: 1 });
    assert.equal(await page('current'), 1, 'moved on by exactly one');
    await playNext();
    assert.equal(await page('current'), 2);
  });
};

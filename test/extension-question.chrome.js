const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startChrome, uncovered, covered } = require('./chrome');
const { sleep, until } = require('./helpers');

for (const mode of ['button', 'keys']) {
  test(`${mode}: both answers work, and the site moves on by one`, async (t) => {
    const c = await startChrome({ mode });
    t.after(() => c.close());
    const feed = await c.session({ pages: 3, minutes: 1 });
    await until(() => feed.isVisible('#answers'), 'the question');
    await feed.click('#play');
    await uncovered(feed);
    await covered(feed);

    await until(() => feed.isVisible('#answers'), 'the question again');
    await feed.click('#keep');
    await until(async () => /3 pages to go/.test(await feed.textContent('#title')), 'finishing');
    for (let i = 0; i < 3; i++) {
      await c.reader.click('#next');
      await sleep(700);
    }
    await uncovered(feed);
    assert.equal(await feed.evaluate('current'), 1);
  });
}

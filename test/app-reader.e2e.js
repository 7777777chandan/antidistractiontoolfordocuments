const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { startApp, writePdf } = require('./app');
const { sleep, until, tempDir } = require('./helpers');

test('landscape window split 1:3, and scrolling turns one page at a time', async (t) => {
  const a = await startApp();
  t.after(() => a.close());
  await a.choose(writePdf(path.join(tempDir(), 'book.pdf'), 6));
  const shown = (n) => until(async () => (await a.reader.getAttribute('#canvas', 'data-page')) === String(n), `page ${n}`);
  const place = () => a.reader.evaluate(() => {
    const s = document.getElementById('sheet');
    return { page: document.getElementById('page').value, top: s.scrollTop, bottom: s.scrollHeight - s.clientHeight };
  });
  await shown(1);

  for (const [width, height] of [[1440, 860], [1120, 640]]) {
    const split = await a.app.evaluate(async ({ BrowserWindow }, size) => {
      const [window] = BrowserWindow.getAllWindows();
      window.setContentSize(...size);
      await new Promise((resolve) => setTimeout(resolve, 300));
      const [feed] = window.contentView.children;
      return { total: window.getContentSize()[0], feed: feed.getBounds().width };
    }, [width, height]);
    const reader = await a.reader.evaluate(() => document.querySelector('.reader').offsetWidth);
    assert.ok(split.total >= 1120);
    assert.ok(Math.abs(split.feed * 3 - reader) <= 4, `video ${split.feed}, PDF ${reader}`);
    const cut = await a.reader.evaluate(() => [...document.querySelectorAll('.panel, .toolbar')].filter((e) => e.scrollWidth > e.clientWidth).length);
    assert.equal(cut, 0, `nothing is cut off at ${width}`);
  }

  await a.reader.hover('#sheet');
  await a.reader.mouse.wheel(0, 100);
  await sleep(300);
  let now = await place();
  assert.equal(now.page, '1', 'scrolls within the page first');
  assert.ok(now.top > 0);

  await a.reader.mouse.wheel(0, 5000);
  await until(async () => { const { top, bottom } = await place(); return top >= bottom - 1; }, 'the bottom of the page');
  await sleep(300);
  assert.equal((await place()).page, '1', 'reaching the bottom does not turn the page');
  // One long flick, as a trackpad sends it. Sent from inside the page, so a slow
  // test machine cannot stretch it into several separate scrolls.
  const flick = () => a.reader.evaluate(async () => {
    for (let i = 0; i < 12; i++) {
      document.getElementById('sheet').dispatchEvent(new WheelEvent('wheel', { deltaY: 200, bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
  });
  await flick();
  await shown(2).catch(async (error) => { throw new Error(`${error.message}, but got ${JSON.stringify(await place())}`); });
  await sleep(300);
  now = await place();
  assert.equal(now.page, '2', 'one flick turns one page only');

  await a.reader.evaluate(() => { document.getElementById('sheet').scrollTop = 0; });
  await a.reader.mouse.wheel(0, -100);
  await shown(1);
  await sleep(300);
  now = await place();
  assert.ok(now.bottom > 0 && now.top >= now.bottom - 2, 'going back lands at the end of the previous page');

  await a.reader.click('#next');
  await shown(2);
  assert.equal((await place()).top, 0);
  await a.reader.click('#prev');
  await shown(1);

  // Zoomed out, the whole page fits, so every scroll is at an edge.
  await a.reader.click('#smaller');
  await a.reader.click('#smaller');
  await until(async () => (await place()).bottom <= 0, 'the page to fit');
  await flick();
  await sleep(500);
  assert.equal((await place()).page, '2', 'one flick turns one page, even when the page fits');
});

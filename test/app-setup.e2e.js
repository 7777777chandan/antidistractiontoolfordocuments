const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startApp, writePdf } = require('./app');
const { until, tempDir } = require('./helpers');

const shown = (a, n) => until(async () => (await a.reader.getAttribute('#canvas', 'data-page')) === String(n), `page ${n}`);

test('opens a PDF, turns pages, and comes back to the same place', async () => {
  const file = writePdf(path.join(tempDir(), 'notes.pdf'), 8);
  let a = await startApp();
  const { profile } = a;
  await a.choose(file);
  await shown(a, 1);
  assert.equal(await a.reader.textContent('#pdf-name'), 'notes.pdf');
  const ink = await a.reader.evaluate(() => {
    const c = document.getElementById('canvas');
    return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.filter((v, i) => i % 4 === 0 && v < 100).length;
  });
  assert.ok(ink > 200, 'the page has visible text');
  await a.reader.click('#next');
  await a.reader.keyboard.press('ArrowRight');
  await shown(a, 3);
  await a.reader.fill('#page', '99');
  await a.reader.keyboard.press('Enter');
  await shown(a, 8);
  await a.reader.fill('#page', '5');
  await a.reader.keyboard.press('Enter');
  await shown(a, 5);
  await a.reader.check('input[value=instagram]');
  await a.begin({ pages: 7, minutes: 12 });
  await until(() => a.reader.isVisible('#end'), 'session');
  await a.close();

  a = await startApp({ profile });
  await shown(a, 5);
  assert.equal(await a.reader.inputValue('#pages'), '7');
  assert.equal(await a.reader.inputValue('#minutes'), '12');
  assert.equal(await a.reader.isChecked('input[value=instagram]'), true);
  await a.close();

  fs.rmSync(file);
  a = await startApp({ profile });
  assert.match(await a.error(), /notes\.pdf.*moved or deleted/);
  const broken = path.join(tempDir(), 'broken.pdf');
  fs.writeFileSync(broken, 'this is not a pdf');
  await a.choose(broken);
  await until(async () => /damaged or not a PDF/.test(await a.error()), 'damaged message');
  await a.reader.click('#start');
  await until(async () => /Choose a PDF first/.test(await a.error()), 'asks for a PDF');
  await a.choose(writePdf(file, 2));
  await shown(a, 2);
  assert.equal(await a.error(), '');
  await a.begin({ pages: 0, minutes: 5 });
  await until(async () => /1 to 500/.test(await a.error()), 'pages message');
  await a.close();
});

test('a feed without videos stays on setup and says to sign in', async () => {
  const a = await startApp({ query: '?count=0', searchMs: 1500 });
  await a.choose(writePdf(path.join(tempDir(), 'a.pdf'), 3));
  await shown(a, 1);
  await a.begin({ pages: 1, minutes: 1 });
  await until(async () => /No video showed up.*sign in/i.test(await a.error()), 'sign-in message');
  assert.equal(await a.reader.isVisible('#end'), false);
  assert.equal(await a.reader.isVisible('#start'), true);

  await a.reader.click('#sign-in');
  await until(() => a.reader.isVisible('#signed-in'), 'sign-in bar');
  await a.reader.click('#signed-in');
  await until(() => a.reader.isVisible('#start'), 'setup again');
  await a.close();
});

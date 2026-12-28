const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { feedHarness } = require('./feed-harness');
const { sleep, until } = require('./helpers');
const h = feedHarness();
before(h.start);
after(h.stop);
const { evaluate, page, open, waitForVideo, playNext } = h;

test('sound is on during the video only', async () => {
  const muted = () => evaluate(() => global.window.webContents.isAudioMuted());
  await open('?mode=scroll');
  await waitForVideo();
  assert.equal(await muted(), true);
  const done = playNext();
  await until(async () => !(await muted()), 'sound on');
  assert.equal(await page('document.querySelector("video").muted'), false);
  await done;
  assert.equal(await muted(), true);
});

test('a site that moves on by itself does not get a second video in', async () => {
  await open('?mode=scroll');
  await waitForVideo();
  await page(`document.querySelector('video').loop = false;
    document.querySelector('#feed').style.scrollSnapType = 'none'; 0`);
  const done = playNext();
  await until(() => page('isPlaying()'), 'playing');
  await sleep(1700);
  await page('document.querySelector("#feed").scrollTop = innerHeight; 0');
  assert.equal((await done).result, 'finished');
  await sleep(300);
  assert.equal(await page('isPlaying()'), 0);
});

test('no video in the page: says so instead of hanging', async () => {
  await open('?count=0');
  assert.equal(await evaluate(() => global.feed.waitForVideo(1000)), false);
  assert.deepEqual(await playNext(), { result: 'not-found', shown: 0 });
});

test('a very long video is cut off', async () => {
  await open('?mode=scroll');
  await waitForVideo();
  const started = Date.now();
  await evaluate(() => { global.feed.capMs = 800; });
  assert.equal((await playNext()).result, 'finished');
  await evaluate(() => { global.feed.capMs = 60000; });
  assert.ok(Date.now() - started < 2800);
  assert.equal(await page('isPlaying()'), 0);
});

test('abort silences a playing video at once', async () => {
  await open('?mode=scroll');
  await waitForVideo();
  await evaluate(() => {
    global.stop = new AbortController();
    global.result = global.feed.playNext({ signal: global.stop.signal });
  });
  await until(() => page('isPlaying()'), 'playing');
  assert.equal(await evaluate(async () => { global.stop.abort(); return global.result; }), 'aborted');
  assert.equal(await page('isPlaying()'), 0);
});

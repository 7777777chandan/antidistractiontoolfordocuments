const { fixture, serveFeed, until, launch } = require('./helpers');

/** Starts the feed controller alone, pointed at the stand-in site. */
function feedHarness() {
  let site, app;
  const evaluate = (fn, arg) => app.evaluate(fn, arg);
  return {
    async start() {
      site = await serveFeed();
      app = await launch(fixture('feed-main.js'));
      await until(() => evaluate(() => Boolean(global.feed)), 'the feed controller');
    },
    async stop() {
      await app?.close();
      site?.close();
    },
    evaluate,
    page: (code) => evaluate((_, c) => global.window.webContents.executeJavaScript(c), code),
    open: (query) => evaluate((_, url) => global.feed.open(url), `${site.url}/${query}`),
    waitForVideo: () => evaluate(() => global.feed.waitForVideo(5000)),
    playNext: () => evaluate(async () => {
      let shown = 0;
      const result = await global.feed.playNext({ onPlaying: () => shown++ });
      return { result, shown };
    }),
  };
}

module.exports = { feedHarness };

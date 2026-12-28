// Runs the feed controller alone, without the app around it.
const { app, BrowserWindow } = require('electron');
const { Feed, FEED_WEB_PREFERENCES } = require('../../src/feed');

app.whenReady().then(() => {
  const window = new BrowserWindow({ width: 420, height: 720, webPreferences: FEED_WEB_PREFERENCES });
  global.window = window;
  global.feed = new Feed(window.webContents, { searchMs: 6000, capMs: 60000 });
});

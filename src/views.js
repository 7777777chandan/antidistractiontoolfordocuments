const path = require('node:path');
const { BrowserWindow, WebContentsView } = require('electron');
const { FEED_WEB_PREFERENCES } = require('./feed');

const PANEL_SHARE = 1 / 4; // video 1 part, PDF 3 parts. Same as the grid in ui/style.css
const SIGN_IN_BAR = 64; // same as .signin in ui/style.css
const ui = (file) => path.join(__dirname, 'ui', file);

/**
 * One window, three layers:
 *   reader  the window's own page: PDF on the left, setup on the right
 *   feed    the real video site, over the right side
 *   shield  over the feed. Solid while reading, clear during a video. It takes every
 *           click, scroll and touch, so none of them reach the feed.
 */
function createViews() {
  const own = {
    preload: path.join(__dirname, 'preload.js'),
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
  };
  const window = new BrowserWindow({
    width: 1440,
    height: 860,
    minWidth: 1120,
    minHeight: 640,
    title: 'Read to Scroll',
    backgroundColor: '#DDE5E0',
    webPreferences: own,
  });
  const feed = new WebContentsView({ webPreferences: FEED_WEB_PREFERENCES });
  const shield = new WebContentsView({ webPreferences: own });
  shield.setBackgroundColor('#00000000');
  window.contentView.addChildView(feed);
  window.contentView.addChildView(shield);

  let signingIn = false;
  const layout = () => {
    const [width, height] = window.getContentSize();
    const panel = Math.round(width * PANEL_SHARE);
    const x = width - panel;
    const top = signingIn ? SIGN_IN_BAR : 0;
    feed.setBounds({ x, y: top, width: panel, height: height - top });
    shield.setBounds({ x, y: 0, width: panel, height });
  };
  window.on('resize', layout);

  const show = (stage) => {
    signingIn = stage === 'signin';
    feed.setVisible(stage !== 'setup');
    shield.setVisible(stage === 'checking' || stage === 'session');
    layout();
  };
  show('setup');

  return {
    window,
    feed,
    shield,
    show,
    load: () => Promise.all([
      window.loadFile(ui('index.html')),
      shield.webContents.loadFile(ui('shield.html')),
    ]),
  };
}

module.exports = { createViews };

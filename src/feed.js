const path = require('node:path');
const { Player } = require('./player');

const AGENT_WORLD = 999; // the isolated world Electron runs preloads in

const FEED_WEB_PREFERENCES = {
  preload: path.join(__dirname, 'feed-agent.js'),
  partition: 'persist:feed', // keeps the user signed in between runs
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  autoplayPolicy: 'no-user-gesture-required',
  backgroundThrottling: false,
};

const NO_STATE = { hasVideo: false, key: null, time: 0, playing: false, finished: null };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The desktop app's feed: a Player that drives an Electron page. */
class Feed extends Player {
  #contents;

  constructor(contents, limits) {
    super({
      state: async () => (await this.#agent('state()')) ?? NO_STATE,
      release: () => this.#agent('release()'),
      hold: () => this.hold(),
      steps: [() => this.#pressDown(), () => this.#agent('scrollNext()')],
      setMuted: (muted) => contents.setAudioMuted(muted),
      gone: () => contents.isDestroyed(),
    }, limits);
    this.#contents = contents;
    this.sendingKeys = false;
    contents.setAudioMuted(true);
  }

  async open(url) {
    this.#contents.setAudioMuted(true);
    this.reset();
    // Big sites redirect and keep loading for a long time. waitForVideo() decides if it worked.
    await Promise.race([this.#contents.loadURL(url).catch(() => {}), sleep(this.searchMs)]);
  }

  async hold() {
    if (this.#contents.isDestroyed()) return;
    this.#contents.setAudioMuted(true);
    await this.#agent('hold()');
  }

  async #pressDown() {
    this.sendingKeys = true;
    this.#contents.focus();
    this.#contents.sendInputEvent({ type: 'keyDown', keyCode: 'Down' });
    this.#contents.sendInputEvent({ type: 'keyUp', keyCode: 'Down' });
    await sleep(50);
    this.sendingKeys = false;
  }

  async #agent(call) {
    if (this.#contents.isDestroyed()) return null;
    const answer = this.#contents
      .executeJavaScriptInIsolatedWorld(AGENT_WORLD, [{ code: `globalThis.feedAgent?.${call}` }])
      .catch(() => null); // the page is between two addresses
    return Promise.race([answer, sleep(1000).then(() => null)]);
  }
}

module.exports = { Feed, FEED_WEB_PREFERENCES };

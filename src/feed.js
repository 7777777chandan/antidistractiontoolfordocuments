const path = require('node:path');

const AGENT_WORLD = 999; // the isolated world Electron runs preloads in
const POLL_MS = 100;

const FEED_WEB_PREFERENCES = {
  preload: path.join(__dirname, 'feed-agent.js'),
  partition: 'persist:feed', // keeps the user signed in between runs
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  autoplayPolicy: 'no-user-gesture-required',
  backgroundThrottling: false,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Drives one feed page: finds the next video, plays it once, stops it. */
class Feed {
  #contents;
  #lastKey = null; // the video most recently shown, so it is never shown twice

  constructor(contents, { searchMs = 20000, capMs = 90000 } = {}) {
    this.#contents = contents;
    this.searchMs = searchMs;
    this.capMs = capMs;
    this.sendingKeys = false;
    contents.setAudioMuted(true);
  }

  async open(url) {
    this.#contents.setAudioMuted(true);
    this.#lastKey = null;
    // Big sites redirect and keep loading for a long time. waitForVideo() decides if it worked.
    await Promise.race([this.#contents.loadURL(url).catch(() => {}), sleep(this.searchMs)]);
  }

  async hold() {
    if (this.#contents.isDestroyed()) return;
    this.#contents.setAudioMuted(true);
    await this.#agent('hold()');
  }

  waitForVideo(ms = this.searchMs, signal) {
    return this.#wait(async () => (await this.#state()).hasVideo, ms, signal);
  }

  /** @returns {Promise<'finished' | 'not-found' | 'aborted'>} */
  async playNext({ onPlaying = () => {}, signal } = {}) {
    try {
      const found = await this.#startNext(signal);
      if (signal?.aborted) return 'aborted';
      if (!found) return 'not-found';
      onPlaying();

      let state;
      await this.#wait(async () => {
        state = await this.#state();
        if (state.key && state.finished !== 'changed') this.#lastKey = state.key;
        return state.finished;
      }, this.capMs, signal);
      return signal?.aborted ? 'aborted' : 'finished';
    } finally {
      await this.hold();
    }
  }

  async #startNext(signal) {
    const deadline = Date.now() + this.searchMs;
    const timeLeft = () => Math.max(0, deadline - Date.now());
    const isNew = async () => {
      const { hasVideo, key } = await this.#state();
      return hasVideo && key !== this.#lastKey;
    };

    while (timeLeft() > 0 && !signal?.aborted) {
      if (!(await isNew())) {
        await this.#pressDown();
        if (!(await this.#wait(isNew, Math.min(1500, timeLeft()), signal))) {
          await this.#agent('scrollNext()');
          if (!(await this.#wait(isNew, Math.min(1500, timeLeft()), signal))) continue;
        }
        await sleep(400); // let the page finish sliding
      }
      if (signal?.aborted) return false;

      const before = await this.#state();
      this.#contents.setAudioMuted(false);
      const moving = await this.#wait(async () => {
        await this.#agent('release()');
        const { playing, time } = await this.#state();
        return playing && time !== before.time;
      }, timeLeft(), signal);
      if (moving) {
        this.#lastKey = (await this.#state()).key;
        return true;
      }
    }
    return false;
  }

  async #pressDown() {
    this.sendingKeys = true;
    this.#contents.focus();
    this.#contents.sendInputEvent({ type: 'keyDown', keyCode: 'Down' });
    this.#contents.sendInputEvent({ type: 'keyUp', keyCode: 'Down' });
    await sleep(50);
    this.sendingKeys = false;
  }

  async #state() {
    return (await this.#agent('state()')) ?? { hasVideo: false, key: null, time: 0, playing: false, finished: null };
  }

  async #agent(call) {
    if (this.#contents.isDestroyed()) return null;
    const answer = this.#contents
      .executeJavaScriptInIsolatedWorld(AGENT_WORLD, [{ code: `globalThis.feedAgent?.${call}` }])
      .catch(() => null); // the page is between two addresses
    return Promise.race([answer, sleep(1000).then(() => null)]);
  }

  async #wait(check, ms, signal) {
    const deadline = Date.now() + ms;
    while (!signal?.aborted && !this.#contents.isDestroyed()) {
      if (await check()) return true;
      if (Date.now() >= deadline) return false;
      await sleep(POLL_MS);
    }
    return false;
  }
}

module.exports = { Feed, FEED_WEB_PREFERENCES };

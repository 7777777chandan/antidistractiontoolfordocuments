// Copied from src/player.js by scripts/build-extension.js. Edit it there.
// Finds the next video, plays it once, stops it. Knows nothing about Electron or Chrome:
// the driver does the touching.
//   state()    -> { hasVideo, key, time, playing, finished }
//   release()  let the video on screen play
//   hold()     stop every video
//   steps      ways to move to the next video, tried in order. A step returns false if it can't.
//   setMuted(muted), gone() -> true once the page is closed

const POLL_MS = 100;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class Player {
  #driver;
  #lastKey = null; // the video most recently shown, so it is never shown twice

  constructor(driver, { searchMs = 20000, capMs = 90000 } = {}) {
    this.#driver = driver;
    this.searchMs = searchMs;
    this.capMs = capMs;
  }

  /** A new page was opened: whatever is on screen counts as new. */
  reset() {
    this.#lastKey = null;
  }

  waitForVideo(ms = this.searchMs, signal) {
    return this.#wait(async () => (await this.#driver.state()).hasVideo, ms, signal);
  }

  /** @returns {Promise<'finished' | 'not-found' | 'aborted'>} */
  async playNext({ onPlaying = () => {}, signal } = {}) {
    try {
      const found = await this.#startNext(signal);
      if (signal?.aborted) return 'aborted';
      if (!found) return 'not-found';
      onPlaying();

      await this.#wait(async () => {
        const { key, finished } = await this.#driver.state();
        if (key && finished !== 'changed') this.#lastKey = key;
        return finished;
      }, this.capMs, signal);
      return signal?.aborted ? 'aborted' : 'finished';
    } finally {
      await this.#driver.hold();
    }
  }

  async #startNext(signal) {
    const driver = this.#driver;
    const deadline = Date.now() + this.searchMs;
    const timeLeft = () => Math.max(0, deadline - Date.now());

    while (timeLeft() > 0 && !signal?.aborted) {
      if (!(await this.#isNew()) && !(await this.#moveOn(timeLeft, signal))) {
        await pause(POLL_MS);
        continue;
      }
      if (signal?.aborted) return false;

      const before = await driver.state();
      driver.setMuted(false);
      const moving = await this.#wait(async () => {
        await driver.release();
        const { playing, time } = await driver.state();
        return playing && time !== before.time;
      }, timeLeft(), signal);
      if (moving) {
        this.#lastKey = (await driver.state()).key;
        return true;
      }
    }
    return false;
  }

  async #isNew() {
    const { hasVideo, key } = await this.#driver.state();
    return hasVideo && key !== this.#lastKey;
  }

  async #moveOn(timeLeft, signal) {
    for (const step of this.#driver.steps) {
      if (signal?.aborted || (await step()) === false) continue;
      if (await this.#wait(() => this.#isNew(), Math.min(1500, timeLeft()), signal)) {
        await pause(400); // let the page finish sliding
        return true;
      }
    }
    return false;
  }

  async #wait(check, ms, signal) {
    const deadline = Date.now() + ms;
    while (!signal?.aborted && !this.#driver.gone()) {
      if (await check()) return true;
      if (Date.now() >= deadline) return false;
      await pause(POLL_MS);
    }
    return false;
  }
}


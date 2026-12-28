// Copied from src/session.js by scripts/build-extension.js. Edit it there.
// The rules of a reading session. No Electron, no clocks: time comes in through tick().

const MAX_TICK_MS = 1000; // a sleeping laptop must not finish the timer

class Session {
  constructor({ pages, minutes, totalPages, currentPage, minuteMs = 60000, dwellMs = 5000 }) {
    this.pages = pages;
    this.roundMs = minutes * minuteMs;
    this.totalPages = totalPages;
    this.currentPage = currentPage;
    this.dwellMs = dwellMs;
    this.counted = new Set();
    this.#startRound();
  }

  #startRound() {
    let ahead = this.#unreadAhead();
    if (ahead === 0) {
      this.counted.clear();
      // Standing on the last page, the reader goes back to the beginning.
      ahead = this.totalPages;
    }
    this.phase = 'reading';
    this.pagesNeeded = Math.min(this.pages, ahead);
    this.pagesRead = 0;
    this.msLeft = this.roundMs;
    this.onPageMs = 0;
  }

  #unreadAhead() {
    let unread = 0;
    for (let p = this.currentPage; p <= this.totalPages; p++) {
      if (!this.counted.has(p)) unread++;
    }
    return unread;
  }

  showPage(page) {
    if (page === this.currentPage) return;
    this.currentPage = page;
    this.onPageMs = 0;
  }

  tick(elapsedMs) {
    if (this.phase === 'video') return;
    const ms = Math.min(elapsedMs, MAX_TICK_MS);

    this.onPageMs += ms;
    if (this.onPageMs >= this.dwellMs && !this.counted.has(this.currentPage)) {
      this.counted.add(this.currentPage);
      this.pagesRead++;
    }
    this.msLeft = Math.max(0, this.msLeft - ms);
    if (this.msLeft > 0) return;

    if (this.pagesRead >= this.pagesNeeded) this.phase = 'video';
    else if (this.phase === 'reading') this.phase = 'asking';
  }

  answer(startNow) {
    if (this.phase === 'asking') this.phase = startNow ? 'video' : 'finishing';
  }

  videoFinished() {
    if (this.phase === 'video') this.#startRound();
  }

  snapshot() {
    const { phase, pagesRead, pagesNeeded, msLeft } = this;
    return { phase, pagesRead, pagesNeeded, msLeft, pageCounted: this.counted.has(this.currentPage) };
  }
}

export { Session };

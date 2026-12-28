// Copied from src/feed-agent.js by scripts/build-extension.js. Edit it there.
// Runs beside the feed page, in an isolated world the site cannot see or call: as a preload in
// the desktop app, as a content script in the Chrome extension.
// It only finds, pauses, plays and watches <video> elements. It reads nothing else.

// The desktop app's page is always the feed, so it starts silent. In Chrome this also loads on
// ordinary visits to the sites, which must be left alone until hold() is called.
let held = !globalThis.chrome?.runtime?.id;
let soundBlocked = false; // Chrome refuses sound until the page has been clicked
let watched = null;

const videos = () => [...document.querySelectorAll('video')];

function visibleArea(el) {
  const r = el.getBoundingClientRect();
  const width = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
  const height = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
  return width > 0 && height > 0 ? width * height : 0;
}

function activeVideo() {
  let best = null;
  let bestArea = 0;
  for (const video of videos()) {
    const area = visibleArea(video);
    if (area > bestArea) [best, bestArea] = [video, area];
  }
  return best;
}

function scroller(el) {
  for (let node = el?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (/auto|scroll/.test(overflowY) && node.scrollHeight > node.clientHeight + 10) return node;
  }
  return document.scrollingElement;
}

// The site calls play() by itself; while held, undo it at once.
document.addEventListener('play', (event) => {
  if (held && event.target instanceof HTMLMediaElement) event.target.pause();
}, true);

document.addEventListener('ended', (event) => {
  if (watched && event.target === watched.video) watched.finished = 'ended';
}, true);

function watch() {
  if (!watched || watched.finished) return;
  const { video } = watched;
  const active = activeVideo();
  if (active !== video || video.currentSrc !== watched.src) {
    // Sites often swap the source just after starting, so settle before calling it a new video.
    if (performance.now() - watched.since > 1500) watched.finished = 'changed';
    else if (active) Object.assign(watched, { video: active, src: active.currentSrc, lastTime: active.currentTime });
    return;
  }
  // Nobody can seek, so going backwards means the video looped.
  if (video.currentTime < watched.lastTime - 0.5) watched.finished = 'ended';
  watched.lastTime = video.currentTime;
}

globalThis.feedAgent = {
  hold() {
    held = true;
    soundBlocked = false;
    watched = null;
    videos().forEach((video) => video.pause());
  },

  release() {
    const video = activeVideo();
    if (!video) return;
    held = false;
    // The user cannot reach the site's own sound button.
    video.muted = soundBlocked;
    video.play().catch((error) => {
      if (error.name === 'NotAllowedError') soundBlocked = true;
    });
    if (!watched) {
      watched = { video, src: video.currentSrc, lastTime: video.currentTime, since: performance.now(), finished: null };
    }
  },

  /** The site's own next button, where there is one. */
  clickNext() {
    const button = document.querySelector('#navigation-button-down button:not([disabled])');
    button?.click();
    return Boolean(button);
  },

  pressDown() {
    for (const type of ['keydown', 'keyup']) {
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent(type, { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, bubbles: true, cancelable: true }),
      );
    }
  },

  scrollNext() {
    const target = scroller(activeVideo());
    target?.scrollBy({ top: target === document.scrollingElement ? innerHeight : target.clientHeight, behavior: 'instant' });
  },

  state() {
    watch();
    const video = activeVideo();
    return {
      hasVideo: Boolean(video?.currentSrc),
      key: video ? `${location.pathname}|${video.currentSrc}` : null,
      time: video?.currentTime ?? 0,
      playing: Boolean(video && !video.paused),
      finished: watched?.finished ?? null,
    };
  },
};

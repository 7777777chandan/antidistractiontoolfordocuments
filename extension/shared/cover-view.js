// Copied from src/ui/cover-view.js by scripts/build-extension.js. Edit it there.
// The cover over the feed: progress, timer and the question. Used by the desktop app's shield
// and, on the real site's page, by the Chrome extension. A plain script, so both can load it.

const MAX_SLIP_LINES = 20;
const pageCount = (n) => `${n} ${n === 1 ? 'page' : 'pages'}`;

function clockText(ms) {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function coverText({ stage, feedName, session: s }) {
  if (stage === 'ready') return ['Ready when you are', 'Press Begin to start the timer and let the videos play with sound.'];
  if (stage === 'checking' || !s) return [`Checking ${feedName}`, 'Reading starts once a video shows up.'];
  const left = Math.max(0, s.pagesNeeded - s.pagesRead);
  const counted = 'This page is counted. Turn to the next one.';
  if (s.phase === 'video') return ['Loading the next video', ''];
  if (s.phase === 'asking') return ['Time is up. Start the video?', `You still have ${pageCount(left)} to read.`];
  if (s.phase === 'finishing') return [`${pageCount(left)} to go`, s.pageCounted ? counted : 'The video starts as soon as you finish.'];
  if (left === 0) return ['Pages done', 'The video starts when the timer ends. Keep reading if you like.'];
  return [`${s.pagesRead} of ${pageCount(s.pagesNeeded)} read`, s.pageCounted ? counted : 'Stay on a page for a few seconds to count it.'];
}

/**
 * Builds the cover inside `parent` and returns a function that shows a state.
 * No innerHTML: some sites forbid it.
 */
function createCover(parent, { keep, play, cancel, begin }) {
  const add = (to, tag, props = {}) => {
    const element = Object.assign(document.createElement(tag), props);
    to.append(element);
    return element;
  };
  const cover = add(parent, 'section', { id: 'cover', className: 'cover' });
  const notice = add(cover, 'p', { id: 'notice', className: 'notice', hidden: true, role: 'status' });
  const slip = add(cover, 'div', { id: 'slip', className: 'slip', hidden: true, ariaHidden: 'true' });
  const clock = add(cover, 'p', { id: 'clock', className: 'clock', hidden: true, role: 'timer' });
  const title = add(cover, 'h1', { id: 'title' });
  const detail = add(cover, 'p', { id: 'detail' });
  const answers = add(cover, 'div', { id: 'answers', className: 'answers', hidden: true });
  add(answers, 'button', { id: 'keep', className: 'primary', textContent: 'Keep reading', onclick: keep });
  add(answers, 'button', { id: 'play', textContent: 'Start video', onclick: play });
  const beginButton = add(cover, 'button', { id: 'begin', className: 'primary', textContent: 'Begin', hidden: true, onclick: begin });
  const cancelButton = add(cover, 'button', { id: 'cancel', textContent: 'Cancel', hidden: true, onclick: cancel });

  const setText = (element, text) => {
    if (element.textContent !== text) element.textContent = text;
  };
  // One line per page to read. Reading a page runs the highlighter over a line.
  const drawSlip = ({ pagesRead, pagesNeeded }) => {
    const lines = Math.min(pagesNeeded, MAX_SLIP_LINES);
    while (slip.children.length > lines) slip.lastChild.remove();
    while (slip.children.length < lines) add(slip, 'i');
    const marked = Math.floor((Math.min(pagesRead, pagesNeeded) / pagesNeeded) * lines);
    [...slip.children].forEach((line, i) => line.classList.toggle('read', i < marked));
  };

  return (state) => {
    const { stage, session, uncovered } = state;
    const [titleText, detailText] = coverText(state);
    cover.hidden = Boolean(uncovered);
    setText(title, titleText);
    setText(detail, detailText);
    setText(notice, state.notice ?? '');
    notice.hidden = !state.notice;
    cancelButton.hidden = stage !== 'checking';
    beginButton.hidden = stage !== 'ready';
    answers.hidden = session?.phase !== 'asking';
    clock.hidden = session?.phase !== 'reading';
    slip.hidden = !session || session.phase === 'video';
    if (session) {
      setText(clock, clockText(session.msLeft));
      drawSlip(session);
    }
  };
}

const $ = (id) => document.getElementById(id);
const MAX_LINES = 20;

const clock = (ms) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const pages = (n) => `${n} ${n === 1 ? 'page' : 'pages'}`;

/** One line on the slip per page to read. Reading a page runs the highlighter over a line. */
function drawSlip(read, needed) {
  const lines = Math.min(needed, MAX_LINES);
  const slip = $('slip');
  while (slip.children.length > lines) slip.lastChild.remove();
  while (slip.children.length < lines) slip.append(document.createElement('i'));
  const marked = Math.floor((Math.min(read, needed) / needed) * lines);
  [...slip.children].forEach((line, i) => line.classList.toggle('read', i < marked));
}

function words({ stage, feedName, session: s }) {
  if (stage === 'checking') return [`Checking ${feedName}`, 'Reading starts once a video shows up.'];
  const left = Math.max(0, s.pagesNeeded - s.pagesRead);
  if (s.phase === 'video') return ['Loading the next video', ''];
  if (s.phase === 'asking') return ['Time is up. Start the video?', `You still have ${pages(left)} to read.`];
  if (s.phase === 'finishing') return [`${pages(left)} to go`, s.pageCounted ? 'This page is counted. Turn to the next one.' : 'The video starts as soon as you finish.'];
  if (left === 0) return ['Pages done', 'The video starts when the timer ends. Keep reading if you like.'];
  return [`${s.pagesRead} of ${pages(s.pagesNeeded)} read`, s.pageCounted ? 'This page is counted. Turn to the next one.' : 'Stay on a page for a few seconds to count it.'];
}

const setText = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};

window.api.onState((state) => {
  const { stage, session, uncovered, notice } = state;
  if (stage !== 'checking' && !session) return;
  $('cover').hidden = uncovered;
  const [title, detail] = words(state);
  setText('title', title);
  setText('detail', detail);
  setText('notice', notice ?? '');
  $('notice').hidden = !notice;
  $('cancel').hidden = stage !== 'checking';
  $('answers').hidden = session?.phase !== 'asking';
  $('clock').hidden = session?.phase !== 'reading';
  $('slip').hidden = !session || session.phase === 'video';
  if (session) {
    setText('clock', clock(session.msLeft));
    drawSlip(session.pagesRead, session.pagesNeeded);
  }
});

$('keep').addEventListener('click', () => window.api.answer(false));
$('play').addEventListener('click', () => window.api.answer(true));
$('cancel').addEventListener('click', () => window.api.end());

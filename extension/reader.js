import * as pdfjs from './pdfjs/build/pdf.min.mjs';
import { createPdfView } from './shared/pdf-view.js';
import { Session } from './shared/session.js';
import { FEEDS } from './shared/feeds.js';
import { validate } from './shared/validate.js';
import { loadLastPdf, loadSettings, saveLastPdf, saveSettings } from './store.js';

const TICK_MS = 200;
const $ = (id) => document.getElementById(id);
const library = new URL('./pdfjs/', import.meta.url);
pdfjs.GlobalWorkerOptions.workerSrc = new URL('build/pdf.worker.min.mjs', library).href;

const settings = await loadSettings();
// Tests shorten the clock: { minuteMs, dwellMs, searchMs, capMs }
const { testClock = {} } = await chrome.storage.local.get('testClock');

let pdf = null; // { key, totalPages, page }
let stage = 'setup'; // 'setup' | 'checking' | 'ready' | 'session'
let session = null;
let uncovered = false;
let notice = null;
let feed = null; // { windowId, tabId, port, timer }
let windowBefore = null;

const showError = (message = '') => { $('error').textContent = message; };
const save = (changes) => saveSettings(Object.assign(settings, changes));

// ---- PDF ----

const view = createPdfView({
  pdfjs,
  library,
  onPage(page) {
    pdf.page = page;
    session?.showPage(page);
    save({ positions: { ...settings.positions, [pdf.key]: page } });
  },
});

async function openPdf(file) {
  const key = `${file.name}|${file.size}`;
  try {
    const opened = await view.open({ name: file.name, data: await file.arrayBuffer(), page: settings.positions[key] ?? 1 });
    pdf = { key, ...opened };
    showError();
    return true;
  } catch (problem) {
    showError(problem.message);
    return false;
  }
}

for (const id of ['choose', 'choose-empty']) $(id).addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async () => {
  const [file] = $('file').files;
  $('file').value = '';
  if (file && (await openPdf(file))) {
    // A full disk only means it will not reopen by itself next time.
    await saveLastPdf(file).catch((error) => console.warn('Could not keep the PDF:', error));
  }
});

// ---- Windows ----

/** Reader on the left three quarters of the screen, feed on the right quarter. */
async function openFeedWindow(url) {
  const { id, state, left, top, width, height } = await chrome.windows.getCurrent();
  windowBefore = { id, state, bounds: { left, top, width, height } };
  const { availLeft = 0, availTop = 0, availWidth, availHeight } = screen;
  const readerWidth = Math.round((availWidth * 3) / 4);
  if (state !== 'normal') await chrome.windows.update(id, { state: 'normal' });
  await chrome.windows.update(id, { left: availLeft, top: availTop, width: readerWidth, height: availHeight });
  const popup = await chrome.windows.create({
    url,
    type: 'popup',
    left: availLeft + readerWidth,
    top: availTop,
    width: availWidth - readerWidth,
    height: availHeight,
  });
  return { windowId: popup.id, tabId: popup.tabs[0].id };
}

async function restoreWindow() {
  if (!windowBefore) return;
  const { id, state, bounds } = windowBefore;
  windowBefore = null;
  await chrome.windows.update(id, state === 'normal' ? bounds : { state }).catch(() => {});
}

// ---- Session ----

const signInFirst = () => {
  const { name, feedUrl } = FEEDS[settings.feed];
  return `No video showed up on ${name}. Open ${new URL(feedUrl).host} in a normal tab, check that you're signed in and a video plays there, then press Start reading again.`;
};

function setStage(next) {
  stage = next;
  document.body.dataset.stage = next;
  $('end').hidden = next === 'setup';
  sendState();
}

function sendState() {
  tell({ type: 'state', state: { stage, uncovered, notice, feedName: FEEDS[settings.feed].name, session: session?.snapshot() ?? null } });
}

function tell(message) {
  try {
    feed?.port?.postMessage(message);
  } catch {
    // The feed window is closing. onRemoved ends the session.
  }
}

$('setup').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (stage !== 'setup') return;
  showError();
  if (!pdf) return showError('Choose a PDF first.');
  const number = (id) => ($(id).value.trim() === '' ? NaN : Number($(id).value));
  const form = { pages: number('pages'), minutes: number('minutes'), feed: document.querySelector('input[name=feed]:checked')?.value };
  const check = validate(form);
  if (!check.ok) return showError(check.error);
  save(form);

  setStage('checking');
  const opened = await openFeedWindow(`${FEEDS[form.feed].feedUrl}#read-to-scroll`);
  if (stage !== 'checking') return chrome.windows.remove(opened.windowId).catch(() => {});
  feed = { ...opened, port: null };
  chrome.tabs.update(feed.tabId, { muted: true }).catch(() => {});
  const early = waiting.get(feed.tabId);
  waiting.clear();
  if (early) connect(early);
  // Covers a page that never loads or lands somewhere this extension may not touch.
  feed.timer = setTimeout(() => stage === 'checking' && end(signInFirst()), (testClock.searchMs ?? 20000) + 5000);
});

function begin() {
  if (stage !== 'ready') return;
  session = new Session({
    pages: settings.pages,
    minutes: settings.minutes,
    totalPages: pdf.totalPages,
    currentPage: pdf.page,
    minuteMs: testClock.minuteMs,
    dwellMs: testClock.dwellMs,
  });
  setStage('session');
  chrome.windows.update(windowBefore.id, { focused: true });
  $('sheet').focus();
}

async function end(message = '') {
  if (stage === 'setup') return;
  const closing = feed;
  feed = null;
  session = null;
  uncovered = false;
  notice = null;
  setStage('setup');
  showError(message);
  clearTimeout(closing?.timer);
  if (closing) await chrome.windows.remove(closing.windowId).catch(() => {});
  await restoreWindow();
}

function videoDone(result) {
  if (session?.phase !== 'video') return;
  uncovered = false;
  if (result === 'not-found') {
    notice = 'The next video did not load, so a new round has started. If this repeats, end the session and check the site in a normal tab.';
  }
  session.videoFinished();
  sendState();
}

$('end').addEventListener('click', () => end());

let last = Date.now();
let phase = null;
setInterval(() => {
  const now = Date.now();
  const elapsed = now - last;
  last = now;
  // A hidden page is not being read.
  if (session && document.visibilityState === 'visible') session.tick(elapsed);
  if (session?.phase === 'video' && phase !== 'video') {
    notice = null;
    tell({ type: 'play' });
  }
  phase = session?.phase ?? null;
  if (session) sendState();
}, TICK_MS);

// ---- Talking to the feed window ----

const waiting = new Map(); // pages that connected before we knew which tab was ours

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'feed' || port.sender?.id !== chrome.runtime.id) return;
  const tabId = port.sender.tab?.id;
  if (feed?.tabId === tabId) connect(port);
  else if (stage === 'checking' && !feed) waiting.set(tabId, port);
});

function connect(port) {
  feed.port = port;
  port.onMessage.addListener((message) => feed?.port === port && hear(message));
  tell({ type: 'check', limits: { searchMs: testClock.searchMs ?? 20000, capMs: testClock.capMs ?? 90000 } });
  sendState();
  // The page was reloaded during a video: count that video as seen.
  videoDone('finished');
}

function hear(message) {
  if (message.type === 'checked' && stage === 'checking') {
    clearTimeout(feed.timer);
    if (!message.found) return end(signInFirst());
    // Chrome plays sound only on a page that has been clicked. Pressing Begin is that click.
    setStage('ready');
  } else if (message.type === 'begin') {
    begin();
  } else if (message.type === 'cancel') {
    end();
  } else if (message.type === 'answer') {
    session?.answer(message.startNow === true);
    sendState();
  } else if (message.type === 'sound') {
    chrome.tabs.update(feed.tabId, { muted: !(message.on && session?.phase === 'video') }).catch(() => {});
  } else if (message.type === 'playing' && session?.phase === 'video') {
    uncovered = true;
    sendState();
  } else if (message.type === 'done') {
    videoDone(message.result);
  }
}

chrome.tabs.onUpdated.addListener((tabId, change) => {
  // A redirect can drop the mark from the address, so the page did not know it was ours.
  if (tabId === feed?.tabId && change.status === 'complete') {
    chrome.tabs.sendMessage(tabId, { type: 'activate' }).catch(() => {});
  }
});
chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === feed?.tabId) end('The video window was closed, so the session ended.');
});

// ---- Start ----

$('pages').value = settings.pages;
$('minutes').value = settings.minutes;
for (const [id, { name }] of Object.entries(FEEDS)) {
  const label = document.createElement('label');
  label.append(
    Object.assign(document.createElement('input'), { type: 'radio', name: 'feed', value: id, checked: id === settings.feed }),
    ` ${name}`,
  );
  $('feeds').append(label);
}
setStage('setup');
const previous = await loadLastPdf().catch(() => null);
if (previous) await openPdf(previous);
document.body.dataset.ready = 'true';

const fs = require('node:fs/promises');
const path = require('node:path');
const { app, dialog, ipcMain, Menu } = require('electron');
const { createViews } = require('./views');
const { Feed } = require('./feed');
const { FEEDS } = require('./feeds');
const { Session } = require('./session');
const { loadSettings, saveSettings } = require('./settings');
const { validate } = require('./validate');

// Tests shorten the clock and point at a local page. Ignored in the installed app.
const test = app.isPackaged ? {} : JSON.parse(process.env.READ_TO_SCROLL_TEST ?? '{}');
const TICK_MS = 200;

// Keyboard media keys would skip videos behind the shield.
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaSessionService');

let views;
let feed;
let settings;
let pdf = null; // { path, totalPages, page }
let stage = 'setup'; // 'setup' | 'signin' | 'checking' | 'session'
let session = null;
let uncovered = false;
let notice = null;
let stop = new AbortController();

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function updateSettings(changes) {
  settings = { ...settings, ...changes };
  try {
    saveSettings(settingsFile(), settings);
  } catch (error) {
    console.error('Could not save settings:', error.message);
  }
}

function sendState() {
  if (views.window.isDestroyed()) return;
  const state = { stage, uncovered, notice, feedName: FEEDS[settings.feed].name, session: session?.snapshot() ?? null };
  for (const contents of [views.window.webContents, views.shield.webContents]) contents.send('state', state);
}

function setStage(next) {
  stage = next;
  views.show(next);
  sendState();
}

// ---- PDF ----

async function readPdf(file) {
  try {
    const data = await fs.readFile(file);
    const page = Number.isInteger(settings.positions[file]) ? settings.positions[file] : 1;
    return { pdf: { path: file, name: path.basename(file), data, page } };
  } catch {
    return { error: `Could not open ${path.basename(file)}. It may have been moved or deleted. Choose it again.` };
  }
}

async function choosePdf() {
  if (stage !== 'setup') return {};
  const { canceled, filePaths } = await dialog.showOpenDialog(views.window, {
    title: 'Choose a PDF',
    properties: ['openFile'],
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  return canceled || !filePaths?.length ? {} : readPdf(filePaths[0]);
}

function pdfReady({ path: file, totalPages, page }) {
  pdf = { path: file, totalPages, page };
  updateSettings({ lastPdf: file });
}

function showPage(page) {
  if (!pdf || !Number.isInteger(page) || page < 1 || page > pdf.totalPages) return;
  pdf.page = page;
  session?.showPage(page);
  updateSettings({ positions: { ...settings.positions, [pdf.path]: page } });
}

// ---- Session ----

async function signIn(name) {
  if (stage !== 'setup' || !Object.hasOwn(FEEDS, name)) return;
  updateSettings({ feed: name });
  setStage('signin');
  views.feed.webContents.focus();
  await feed.open(test.feedUrl ?? FEEDS[name].signInUrl);
}

async function start({ pages, minutes, feed: name }) {
  if (stage !== 'setup') return {};
  if (!pdf) return { error: 'Choose a PDF first.' };
  const check = validate({ pages, minutes, feed: name });
  if (!check.ok) return { error: check.error };
  updateSettings({ pages, minutes, feed: name });

  stop = new AbortController();
  const { signal } = stop;
  notice = null;
  setStage('checking');
  const deadline = Date.now() + feed.searchMs;
  await feed.open(test.feedUrl ?? FEEDS[name].feedUrl);
  const found = await feed.waitForVideo(Math.max(1000, deadline - Date.now()), signal);
  if (signal.aborted) return {};
  if (!found) {
    end();
    return { error: `No video showed up on ${FEEDS[name].name}. Check your connection, sign in, then press Start again.` };
  }

  session = new Session({
    pages, minutes, totalPages: pdf.totalPages, currentPage: pdf.page, minuteMs: test.minuteMs, dwellMs: test.dwellMs,
  });
  setStage('session');
  return {};
}

function end() {
  stop.abort();
  session = null;
  uncovered = false;
  notice = null;
  setStage('setup');
  feed.open('about:blank');
}

async function playVideo() {
  const { signal } = stop;
  notice = null;
  const result = await feed.playNext({
    signal,
    onPlaying: () => {
      uncovered = true;
      sendState();
    },
  });
  if (signal.aborted) return;
  uncovered = false;
  if (result === 'not-found') {
    notice = `The next video did not load, so a new round has started. If this repeats, end the session and sign in to ${FEEDS[settings.feed].name}.`;
  }
  session.videoFinished();
  views.window.webContents.focus();
  sendState();
}

function runClock() {
  let last = Date.now();
  let phase = null;
  const timer = setInterval(() => {
    const now = Date.now();
    const elapsed = now - last;
    last = now;
    const { window } = views;
    if (window.isDestroyed()) return clearInterval(timer);
    if (!session) {
      phase = null;
      return;
    }
    if (window.isVisible() && !window.isMinimized()) session.tick(elapsed);
    if (session.phase === 'video' && phase !== 'video') playVideo();
    phase = session.phase;
    sendState();
  }, TICK_MS);
}

// ---- Wiring ----

function guardFeed(contents) {
  const allowed = (url) => /^https:/.test(url) || (test.feedUrl && url.startsWith(new URL(test.feedUrl).origin));
  contents.on('before-input-event', (event) => {
    if (stage !== 'signin' && !feed.sendingKeys) event.preventDefault();
  });
  contents.on('will-navigate', (event) => {
    if (!allowed(event.url)) event.preventDefault();
  });
  // Some sign-in buttons open a new window. Keep it in the panel.
  contents.setWindowOpenHandler(({ url }) => {
    if (stage === 'signin' && allowed(url)) contents.loadURL(url).catch(() => {});
    return { action: 'deny' };
  });
  contents.on('will-prevent-unload', (event) => event.preventDefault());
  contents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  contents.session.setPermissionCheckHandler(() => false);
  contents.session.on('will-download', (event) => event.preventDefault());
}

function handle(channel, handler) {
  ipcMain.handle(channel, (event, ...args) => {
    const own = [views.window.webContents, views.shield.webContents];
    if (!own.includes(event.sender)) throw new Error('Not allowed');
    return handler(...args);
  });
}

app.whenReady().then(async () => {
  // No reload, zoom or developer shortcuts. macOS needs a menu for copy and paste.
  Menu.setApplicationMenu(
    process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null,
  );
  settings = loadSettings(settingsFile());
  views = createViews();
  feed = new Feed(views.feed.webContents, { searchMs: test.searchMs, capMs: test.capMs });
  guardFeed(views.feed.webContents);

  handle('get-setup', () => ({
    pages: settings.pages,
    minutes: settings.minutes,
    feed: settings.feed,
    feeds: Object.entries(FEEDS).map(([id, { name }]) => ({ id, name })),
  }));
  handle('choose-pdf', choosePdf);
  handle('open-last-pdf', () => (settings.lastPdf ? readPdf(settings.lastPdf) : {}));
  handle('pdf-ready', pdfReady);
  handle('show-page', showPage);
  handle('sign-in', signIn);
  handle('sign-in-done', () => stage === 'signin' && end());
  handle('start', start);
  handle('answer', (startNow) => session?.answer(startNow === true));
  handle('end', end);

  await views.load();
  runClock();
});

app.on('window-all-closed', () => app.quit());

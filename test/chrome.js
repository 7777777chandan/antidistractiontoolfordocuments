const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { fixture, serveFeed, until, tempDir } = require('./helpers');
const { writePdf } = require('./app');

const extension = path.join(__dirname, '../extension');

/** A throwaway certificate, and the fingerprint that lets only the test browser accept it. */
function certificate() {
  const dir = tempDir();
  const [key, cert] = [path.join(dir, 'key.pem'), path.join(dir, 'cert.pem')];
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=stand-in',
    '-addext', 'subjectAltName=DNS:www.youtube.com,DNS:www.instagram.com', '-keyout', key, '-out', cert,
  ], { stdio: 'ignore' });
  const tls = { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
  const spki = new crypto.X509Certificate(tls.cert).publicKey.export({ type: 'spki', format: 'der' });
  return { tls, fingerprint: crypto.createHash('sha256').update(spki).digest('base64') };
}

/** Real Chromium with the extension loaded. The stand-in feed answers for the real addresses. */
async function startChrome({ mode = 'scroll', count = 6, profile = tempDir(), clock = {} } = {}) {
  const html = fs.readFileSync(fixture('feed.html'), 'utf8').replace('location.search', JSON.stringify(`?mode=${mode}&count=${count}`));
  const { tls, fingerprint } = certificate();
  const site = await serveFeed({ tls, html: () => html });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: false,
    viewport: null,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      '--no-sandbox',
      '--no-proxy-server',
      `--host-resolver-rules=MAP * 127.0.0.1:${site.port}`, // nothing reaches the internet
      `--ignore-certificate-errors-spki-list=${fingerprint}`,
    ],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;
  await worker.evaluate((testClock) => chrome.storage.local.set({ testClock }), {
    minuteMs: 2000, dwellMs: 300, searchMs: 5000, ...clock,
  });
  const reader = await context.newPage();
  await reader.goto(`chrome-extension://${id}/reader.html`);
  await reader.waitForSelector('body[data-ready]');

  const feedPage = () => context.pages().find((page) => page.url().includes('www.youtube.com') || page.url().includes('www.instagram.com'));
  return {
    context,
    reader,
    profile,
    feedPage,
    error: () => reader.textContent('#error'),
    async choose(pages = 12, name = 'book.pdf') {
      await reader.setInputFiles('#file', writePdf(path.join(tempDir(), name), pages));
      await until(() => reader.getAttribute('#canvas', 'data-page'), 'the PDF');
    },
    async start({ pages, minutes }) {
      await reader.fill('#pages', String(pages));
      await reader.fill('#minutes', String(minutes));
      await reader.click('#start');
    },
    /** Starts a session and presses Begin. Returns the feed window's page. */
    async session(form) {
      await this.choose();
      await this.start(form);
      const feed = await until(feedPage, 'the feed window');
      await feed.click('#begin', { timeout: 10000 });
      await until(async () => (await reader.getAttribute('body', 'data-stage')) === 'session', 'the session');
      return feed;
    },
    async close() {
      await context.close();
      site.close();
    },
  };
}

const uncovered = (feed) => until(async () => !(await feed.isVisible('#cover')), 'the video');
const covered = (feed) => until(() => feed.isVisible('#cover'), 'the cover');

module.exports = { startChrome, uncovered, covered };

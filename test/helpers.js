const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright-core');

const fixture = (name) => path.join(__dirname, 'fixtures', name);

/** A local stand-in for the video sites. */
async function serveFeed({ tls, html = () => fs.readFileSync(fixture('feed.html')) } = {}) {
  const answer = (req, res) => {
    if (req.url.startsWith('/clip.webm')) {
      const clip = fs.readFileSync(fixture('clip.webm'));
      const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
      const start = range ? Number(range[1]) : 0;
      const end = range?.[2] ? Number(range[2]) : clip.length - 1;
      res.writeHead(range ? 206 : 200, {
        'content-type': 'video/webm',
        'accept-ranges': 'bytes',
        'content-length': end - start + 1,
        ...(range && { 'content-range': `bytes ${start}-${end}/${clip.length}` }),
      });
      res.end(clip.subarray(start, end + 1));
    } else {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(html());
    }
  };
  const server = tls ? https.createServer(tls, answer) : http.createServer(answer);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    port,
    url: `http://127.0.0.1:${port}`,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check, what, ms = 10000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await sleep(50);
  }
  throw new Error(`Timed out waiting for: ${what}`);
}

const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rts-'));

/** Each run gets its own profile, so test files can run side by side. */
function launch(entry, { profile = tempDir(), env = {} } = {}) {
  const fullEnv = { ...process.env, ...env };
  delete fullEnv.NODE_OPTIONS; // Electron rejects some of Node's options
  return _electron.launch({ args: ['--no-sandbox', `--user-data-dir=${profile}`, entry], env: fullEnv, timeout: 15000 });
}

module.exports = { fixture, serveFeed, sleep, until, tempDir, launch };

// Starts a built app and checks that its window really opens.
// Usage: node scripts/smoke.js <path to the executable>
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PORT = 9333;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rts-smoke-'));
const env = { ...process.env };
delete env.NODE_OPTIONS;
const args = [`--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`];
if (process.platform === 'linux') args.push('--no-sandbox');
const app = spawn(process.argv[2], args, { env, stdio: 'ignore' });

const finish = (code, message) => {
  console.log(message);
  app.kill();
  process.exit(code);
};
app.on('error', (error) => finish(1, `Could not start: ${error.message}`));
app.on('exit', (code) => finish(1, `The app closed by itself (code ${code})`));

(async () => {
  for (let i = 0; i < 60; i++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    try {
      const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const titles = pages.map((page) => page.title);
      if (titles.includes('Read to Scroll') && titles.includes('Feed cover')) finish(0, 'The app opened.');
    } catch {
      // Not listening yet.
    }
  }
  finish(1, 'The window did not open within 30 seconds.');
})();

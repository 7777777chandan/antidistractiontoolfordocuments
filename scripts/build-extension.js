// Copies the shared code and pdf.js into extension/, so that folder is complete by itself.
// Run after changing anything in src/ that the extension uses: npm run build:extension
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const note = (file) => `// Copied from ${file} by scripts/build-extension.js. Edit it there.\n`;

const asModule = (file) => note(file) + read(file)
  .replace(/^const (\{.*\}) = require\('(\.\/[\w-]+)'\);$/gm, "import $1 from '$2.js';")
  .replace(/^module\.exports = (\{.*\});$/m, 'export $1;');
const asScript = (file) => note(file) + read(file).replace(/^module\.exports = .*\n/m, '');
const FONT = '../../node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2';

/** Every generated text file, so the test can compare them with what is committed. */
function sharedFiles() {
  return {
    'session.js': asModule('src/session.js'),
    'feeds.js': asModule('src/feeds.js'),
    'validate.js': asModule('src/validate.js'),
    'player.js': asScript('src/player.js'),
    'feed-agent.js': asScript('src/feed-agent.js'),
    'cover-view.js': asScript('src/ui/cover-view.js'),
    'pdf-view.js': note('src/ui/pdf-view.js') + read('src/ui/pdf-view.js'),
    'cover.css': read('src/ui/cover.css'),
    'style.css': read('src/ui/style.css').replace(FONT, 'font.woff2'),
  };
}

function build() {
  const out = path.join(root, 'extension');
  for (const folder of ['shared', 'pdfjs']) fs.rmSync(path.join(out, folder), { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'shared'), { recursive: true });
  for (const [name, text] of Object.entries(sharedFiles())) fs.writeFileSync(path.join(out, 'shared', name), text);
  fs.copyFileSync(path.join(root, 'src/ui', FONT), path.join(out, 'shared/font.woff2'));
  // The font's licence has to travel with it.
  fs.copyFileSync(
    path.join(root, 'node_modules/@fontsource-variable/atkinson-hyperlegible-next/LICENSE'),
    path.join(out, 'shared/font-LICENSE.txt'),
  );
  fs.copyFileSync(path.join(root, 'build/icon-128.png'), path.join(out, 'icon.png'));
  for (const item of ['LICENSE', 'build/pdf.min.mjs', 'build/pdf.worker.min.mjs', 'cmaps', 'standard_fonts', 'wasm', 'iccs']) {
    fs.cpSync(path.join(root, 'node_modules/pdfjs-dist', item), path.join(out, 'pdfjs', item), { recursive: true });
  }
}

module.exports = { sharedFiles };
if (require.main === module) build();

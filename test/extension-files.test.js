const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedFiles } = require('../scripts/build-extension');

const folder = path.join(__dirname, '../extension');

test('extension/shared matches src (if not: npm run build:extension)', () => {
  for (const [name, text] of Object.entries(sharedFiles())) {
    assert.equal(fs.readFileSync(path.join(folder, 'shared', name), 'utf8'), text, name);
  }
});

test('every file the manifest and pages name is in the folder', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
  const html = fs.readFileSync(path.join(folder, 'reader.html'), 'utf8');
  const named = [
    manifest.background.service_worker,
    ...Object.values(manifest.icons),
    ...manifest.content_scripts.flatMap(({ js }) => js),
    ...manifest.web_accessible_resources.flatMap(({ resources }) => resources),
    ...[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(([, file]) => file),
    'pdfjs/build/pdf.worker.min.mjs',
    'pdfjs/LICENSE',
    'shared/font-LICENSE.txt',
  ];
  for (const file of named) assert.ok(fs.existsSync(path.join(folder, file)), file);
});

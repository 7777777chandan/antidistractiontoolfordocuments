const { serveFeed, until, tempDir, launch } = require('./helpers');
const path = require('node:path');
const fs = require('node:fs');

/** A small PDF with one numbered line per page. */
function writePdf(file, pageCount) {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const kids = [];
  for (let i = 1; i <= pageCount; i++) {
    const text = `BT /F1 40 Tf 72 700 Td (Page ${i}) Tj ET`;
    objects.push(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${objects.length} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    kids.push(`${objects.length} 0 R`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pageCount} >>`;
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  fs.writeFileSync(file, out);
  return file;
}

/** Starts the real app against the stand-in site, with a short clock. */
async function startApp({ query = '?mode=keys', profile = tempDir(), ...clock } = {}) {
  const site = await serveFeed();
  const config = { feedUrl: `${site.url}/${query}`, minuteMs: 2000, dwellMs: 300, searchMs: 4000, ...clock };
  const app = await launch(path.join(__dirname, '..'), { profile, env: { READ_TO_SCROLL_TEST: JSON.stringify(config) } }).catch((error) => {
    site.close(); // or the test run never ends
    throw error;
  });
  const find = (name) => until(() => app.windows().find((w) => w.url().endsWith(name)), name);
  const reader = await find('index.html');
  const shield = await find('shield.html');
  await reader.waitForSelector('body[data-ready]');
  const feed = (code) => app.evaluate(async ({ webContents }, [c]) => {
    const view = webContents.getAllWebContents().find((w) => w.session !== webContents.getAllWebContents().find((o) => o.getURL().endsWith('index.html')).session);
    return view.executeJavaScript(c);
  }, [code]);
  return {
    app,
    reader,
    shield,
    feed,
    profile,
    error: () => reader.textContent('#error'),
    async choose(file) {
      await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, file);
      await reader.click('#choose');
    },
    async begin({ pages, minutes }) {
      await reader.fill('#pages', String(pages));
      await reader.fill('#minutes', String(minutes));
      await reader.click('#start');
    },
    title: () => shield.textContent('#title'),
    covered: () => shield.isVisible('#cover'),
    async close() {
      await app.close();
      site.close();
    },
  };
}

module.exports = { startApp, writePdf };

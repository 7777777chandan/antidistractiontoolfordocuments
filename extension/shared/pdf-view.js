// Copied from src/ui/pdf-view.js by scripts/build-extension.js. Edit it there.
// The PDF side: one page at a time, turned by scrolling, buttons or keys.
// Expects the elements in index.html. Used by the desktop app and the Chrome extension.

const $ = (id) => document.getElementById(id);

/**
 * @param pdfjs    the pdf.js module
 * @param library  address of the folder with cmaps/, standard_fonts/, wasm/ and iccs/
 * @param onPage   called with the page number when the reader turns a page
 * @returns open({ name, data, page }) -> { totalPages, page }, or throws an error worth showing
 */
export function createPdfView({ pdfjs, library, onPage }) {
  let doc = null;
  let page = 1;
  let zoom = 1;
  let rendering = null;
  let renderCount = 0;

  async function open(pdf) {
    let opened;
    try {
      opened = await pdfjs.getDocument({
        data: new Uint8Array(pdf.data),
        cMapUrl: new URL('cmaps/', library).href,
        standardFontDataUrl: new URL('standard_fonts/', library).href,
        wasmUrl: new URL('wasm/', library).href,
        iccUrl: new URL('iccs/', library).href,
      }).promise;
    } catch (problem) {
      throw new Error(problem?.name === 'PasswordException'
        ? `${pdf.name} is password-protected. Remove the password, then choose it again.`
        : `${pdf.name} is damaged or not a PDF. Choose another file.`);
    }
    const previous = doc;
    doc = opened;
    previous?.loadingTask.destroy();
    page = Math.min(Math.max(1, pdf.page), doc.numPages);
    $('pdf-name').textContent = pdf.name;
    $('chosen').textContent = `${pdf.name}, ${doc.numPages} ${doc.numPages === 1 ? 'page' : 'pages'}`;
    $('choose').textContent = 'Change';
    $('total').textContent = doc.numPages;
    $('tools').hidden = false;
    $('empty').hidden = true;
    $('canvas').hidden = false;
    render();
    return { totalPages: doc.numPages, page };
  }

  async function render() {
    if (!doc) return;
    const mine = ++renderCount;
    rendering?.cancel();
    $('page').value = page;
    $('prev').disabled = page === 1;
    $('next').disabled = page === doc.numPages;
    try {
      const current = await doc.getPage(page);
      if (mine !== renderCount) return;
      const width = $('sheet').clientWidth - 48;
      const scale = (width / current.getViewport({ scale: 1 }).width) * zoom;
      const viewport = current.getViewport({ scale: scale * devicePixelRatio });
      // Draw aside first, so turning a page never flashes white.
      const next = document.createElement('canvas');
      next.width = viewport.width;
      next.height = viewport.height;
      rendering = current.render({ canvas: next, viewport });
      await rendering.promise;
      if (mine !== renderCount) return;
      const canvas = $('canvas');
      canvas.width = next.width;
      canvas.height = next.height;
      canvas.style.width = `${viewport.width / devicePixelRatio}px`;
      canvas.getContext('2d').drawImage(next, 0, 0);
      canvas.dataset.page = page;
    } catch (problem) {
      if (problem?.name !== 'RenderingCancelledException') console.error(problem);
    }
  }

  function goTo(target, { atEnd = false } = {}) {
    if (!doc) return;
    const next = Math.min(Math.max(1, target), doc.numPages);
    if (!Number.isInteger(next) || next === page) {
      $('page').value = page;
      return;
    }
    page = next;
    onPage(page);
    $('sheet').scrollTop = 0;
    render().then(() => {
      if (atEnd && page === next) $('sheet').scrollTop = $('sheet').scrollHeight;
    });
  }

  const setZoom = (value) => {
    zoom = Math.min(3, Math.max(0.5, value));
    render();
  };

  $('prev').addEventListener('click', () => goTo(page - 1));
  $('next').addEventListener('click', () => goTo(page + 1));
  $('smaller').addEventListener('click', () => setZoom(zoom - 0.25));
  $('bigger').addEventListener('click', () => setZoom(zoom + 0.25));
  $('page').addEventListener('change', () => goTo(Number($('page').value)));
  addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === 'ArrowRight' || event.key === 'PageDown') goTo(page + 1);
    else if (event.key === 'ArrowLeft' || event.key === 'PageUp') goTo(page - 1);
    else return;
    event.preventDefault();
  });
  // Scrolling moves within the page. At its edge, a new scroll (or a firm push) turns exactly one
  // page, then waits for a pause, so one trackpad flick cannot run through several pages.
  const PAUSE_MS = 200;
  const PUSH_PX = 400;
  let lastWheel = 0;
  let pushed = 0;
  let turned = false;
  $('sheet').addEventListener('wheel', (event) => {
    if (event.ctrlKey || !doc) return;
    const fresh = event.timeStamp - lastWheel > PAUSE_MS;
    lastWheel = event.timeStamp;
    if (fresh) {
      pushed = 0;
      turned = false;
    }
    if (turned) return event.preventDefault();
    const sheet = $('sheet');
    const down = event.deltaY > 0;
    const atEdge = down ? sheet.scrollTop + sheet.clientHeight >= sheet.scrollHeight - 1 : sheet.scrollTop <= 0;
    if (!atEdge || event.deltaY === 0) {
      pushed = 0;
      return;
    }
    pushed += Math.abs(event.deltaY);
    if (!fresh && pushed < PUSH_PX) return;
    turned = true;
    event.preventDefault();
    goTo(page + (down ? 1 : -1), { atEnd: !down });
  }, { passive: false });

  let resizing;
  new ResizeObserver(() => {
    clearTimeout(resizing);
    resizing = setTimeout(render, 100);
  }).observe($('sheet'));

  return { open };
}

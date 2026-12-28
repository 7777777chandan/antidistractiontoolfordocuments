import * as pdfjs from '../../node_modules/pdfjs-dist/build/pdf.mjs';
import { createPdfView } from './pdf-view.js';

const { api } = window;
const $ = (id) => document.getElementById(id);
const library = new URL('../../node_modules/pdfjs-dist/', import.meta.url);
pdfjs.GlobalWorkerOptions.workerSrc = new URL('build/pdf.worker.mjs', library).href;

const view = createPdfView({ pdfjs, library, onPage: (page) => api.showPage(page) });
let stage = 'setup';

const showError = (message = '') => { $('error').textContent = message; };

async function openPdf({ pdf, error }) {
  if (error) return showError(error);
  if (!pdf) return; // the user closed the file chooser
  try {
    const opened = await view.open(pdf);
    showError();
    await api.pdfReady({ path: pdf.path, ...opened });
  } catch (problem) {
    showError(problem.message);
  }
}

// ---- Setup ----

const chosenFeed = () => document.querySelector('input[name=feed]:checked')?.value;

function nameSignIn() {
  const label = document.querySelector('input[name=feed]:checked')?.parentElement.textContent.trim();
  $('sign-in').textContent = `Sign in to ${label}`;
}

for (const id of ['choose', 'choose-empty']) {
  $(id).addEventListener('click', async () => openPdf(await api.choosePdf()));
}
$('sign-in').addEventListener('click', () => {
  showError();
  api.signIn(chosenFeed());
});
$('signed-in').addEventListener('click', () => api.signInDone());
$('end').addEventListener('click', () => api.end());
$('setup').addEventListener('submit', async (event) => {
  event.preventDefault();
  showError();
  const number = (id) => ($(id).value.trim() === '' ? NaN : Number($(id).value));
  const { error } = await api.start({ pages: number('pages'), minutes: number('minutes'), feed: chosenFeed() });
  if (error) showError(error);
  else $('sheet').focus();
});

api.onState((state) => {
  if (state.stage === stage) return;
  stage = state.stage;
  document.body.dataset.stage = stage;
  $('setup').hidden = stage === 'signin';
  $('setup').inert = stage !== 'setup';
  $('signin').hidden = stage !== 'signin';
  $('end').hidden = stage !== 'session';
});

const setup = await api.getSetup();
$('pages').value = setup.pages;
$('minutes').value = setup.minutes;
for (const { id, name } of setup.feeds) {
  const label = document.createElement('label');
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'feed', value: id, checked: id === setup.feed });
  input.addEventListener('change', nameSignIn);
  label.append(input, ` ${name}`);
  $('feeds').append(label);
}
nameSignIn();
document.body.dataset.stage = stage;
await openPdf(await api.openLastPdf());
document.body.dataset.ready = 'true';

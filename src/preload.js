const { contextBridge, ipcRenderer } = require('electron');

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('api', {
  getSetup: call('get-setup'),
  choosePdf: call('choose-pdf'),
  openLastPdf: call('open-last-pdf'),
  pdfReady: call('pdf-ready'),
  showPage: call('show-page'),
  signIn: call('sign-in'),
  signInDone: call('sign-in-done'),
  start: call('start'),
  answer: call('answer'),
  end: call('end'),
  onState: (listener) => ipcRenderer.on('state', (_event, state) => listener(state)),
});

// What the extension remembers, all on this computer: settings, where you were in each PDF, and
// a copy of the last PDF, because a web page may not reopen a file by its path.

const DEFAULTS = { pages: 5, minutes: 10, feed: 'youtube', positions: {} };

export async function loadSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...DEFAULTS, ...settings };
}

export const saveSettings = (settings) => chrome.storage.local.set({ settings });

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('read-to-scroll', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function files(mode, act) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('files', mode);
      const request = act(transaction.objectStore('files'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export const saveLastPdf = (file) => files('readwrite', (store) => store.put(file, 'last'));
export const loadLastPdf = () => files('readonly', (store) => store.get('last'));

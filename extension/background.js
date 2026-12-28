// Opens the reader, and closes a feed window whose reader is gone. Holds no state: Chrome stops
// this script whenever it is idle.

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('reader.html');
  const [open] = await chrome.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [url] });
  if (!open) return chrome.tabs.create({ url });
  await chrome.tabs.update(open.tabId, { active: true });
  await chrome.windows.update(open.windowId, { focused: true });
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === 'reader-gone' && sender.id === chrome.runtime.id && sender.tab) {
    chrome.tabs.remove(sender.tab.id).catch(() => {});
  }
});

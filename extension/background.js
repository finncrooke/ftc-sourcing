importScripts('config.js');

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'ftc-sel', title: 'Look up "%s" in FTC', contexts: ['selection'] });
});

// Toolbar icon toggles the panel on the current listing
chrome.action.onClicked.addListener((tab) => {
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'ftc-toggle' }).catch(() => {});
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  const q = (info.selectionText || '').trim();
  if (!q) return;
  const { siteUrl } = await chrome.storage.sync.get('siteUrl');
  const base = (siteUrl || FTC_DEFAULT_URL).replace(/\/+$/, '');
  chrome.tabs.create({ url: base + '/?q=' + encodeURIComponent(q) });
});

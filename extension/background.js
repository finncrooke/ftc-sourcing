importScripts('config.js');

const ASIN_RE = /\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN)\/([A-Z0-9]{10})/i;
function asinFrom(url) {
  try {
    const u = new URL(url);
    if (!/(^|\.)amazon\.co\.uk$/.test(u.hostname)) return null;
    const m = u.pathname.match(ASIN_RE);
    return m ? m[1].toUpperCase() : null;
  } catch { return null; }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  chrome.contextMenus.create({ id: 'ftc-sel', title: 'Look up "%s" in FTC', contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'ftc-link', title: 'Look up this link in FTC', contexts: ['link'] });
});
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

async function push(q) {
  if (!q) return;
  await chrome.storage.session.set({ q, at: Date.now() });
  chrome.runtime.sendMessage({ type: 'ftc-lookup', q }).catch(() => {});
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  // open() must run synchronously inside the user gesture
  if (tab?.windowId != null) chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  const q = info.menuItemId === 'ftc-link' ? (asinFrom(info.linkUrl) || info.linkUrl) : (info.selectionText || '').trim();
  push(q);
});

async function fromTab(tab) {
  if (!tab?.active || !tab.url) return;
  const asin = asinFrom(tab.url);
  if (asin) push(asin);
}
chrome.tabs.onUpdated.addListener((id, change, tab) => { if (change.url || change.status === 'complete') fromTab(tab); });
chrome.tabs.onActivated.addListener(async ({ tabId }) => { try { fromTab(await chrome.tabs.get(tabId)); } catch {} });

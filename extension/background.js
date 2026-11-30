importScripts('config.js');

// ---- Self-update -------------------------------------------------------------
// The extension is loaded unpacked from a folder Claude can write to. When new files land there,
// version.json changes; we notice and reload ourselves so you never have to reinstall.
async function checkForUpdate() {
  try {
    const r = await fetch(chrome.runtime.getURL('version.json') + '?t=' + Date.now(), { cache: 'no-store' });
    const { version } = await r.json();
    if (version && version !== chrome.runtime.getManifest().version) chrome.runtime.reload();
  } catch {}
}
chrome.alarms.create('ftc-update-check', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'ftc-update-check') checkForUpdate(); });
chrome.tabs.onUpdated.addListener((_id, change, tab) => {
  if (change.status === 'loading' && /^https:\/\/www\.amazon\.co\.uk\//.test(tab.url || '')) checkForUpdate();
});
checkForUpdate();

// ---- Menu + toolbar ------------------------------------------------------------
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

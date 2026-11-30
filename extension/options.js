(async () => {
  const u = document.getElementById('u');
  const { siteUrl } = await chrome.storage.sync.get('siteUrl');
  u.value = siteUrl || FTC_DEFAULT_URL;
  document.getElementById('s').onclick = async () => {
    await chrome.storage.sync.set({ siteUrl: u.value.trim() });
    document.getElementById('ok').textContent = 'Saved — close and reopen the side panel.';
  };
})();

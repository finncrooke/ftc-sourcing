// Sits between the Amazon page (content script) and the FTC site, relaying messages both ways.
(async () => {
  const f = document.getElementById('f');
  const asin = new URLSearchParams(location.search).get('asin') || '';
  const { siteUrl } = await chrome.storage.sync.get('siteUrl');
  const base = (siteUrl || FTC_DEFAULT_URL).replace(/\/+$/, '');
  const siteOrigin = new URL(base).origin;
  let siteReady = false;
  const queue = [];
  f.src = base + '/?embed=1' + (asin ? '&q=' + encodeURIComponent(asin) : '');

  const toSite = (m) => { if (!siteReady) queue.push(m); else f.contentWindow.postMessage(m, siteOrigin); };

  window.addEventListener('message', (e) => {
    if (e.source === f.contentWindow) {
      if (e.data?.type === 'ftc-ready') { siteReady = true; queue.splice(0).forEach(toSite); }
      return;
    }
    if (e.source === window.parent && e.origin === 'https://www.amazon.co.uk') {
      if (e.data?.type === 'ftc-lookup' || e.data?.type === 'ftc-page') toSite(e.data);
    }
  });
  window.parent.postMessage({ type: 'ftc-frame-ready' }, 'https://www.amazon.co.uk');
})();

(async () => {
  const f = document.getElementById('f');
  const { siteUrl } = await chrome.storage.sync.get('siteUrl');
  const base = (siteUrl || FTC_DEFAULT_URL).replace(/\/+$/, '');
  const origin = new URL(base).origin;
  const { q } = await chrome.storage.session.get('q');
  f.src = base + '/?embed=1' + (q ? '&q=' + encodeURIComponent(q) : '');

  let ready = false, queued = null, last = q || null;
  f.addEventListener('load', () => { ready = true; if (queued) { send(queued); queued = null; } });
  function send(query) {
    if (!ready) { queued = query; return; }
    f.contentWindow.postMessage({ type: 'ftc-lookup', q: query }, origin);
  }
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === 'ftc-lookup' && m.q && m.q !== last) { last = m.q; send(m.q); }
  });
})();

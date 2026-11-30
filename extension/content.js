// Injects the FTC panel on Amazon UK product listing pages only.
(() => {
  if (window.top !== window) return;
  const AMAZON_ID = 'A3P5ROKL5A1OLE';
  const WIDTH = 400;
  const ASIN_RE = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?#]|$)/i;

  let host, frame, tabBtn, currentAsin = null, open = true, ready = false, queue = [];
  let siteBase = FTC_DEFAULT_URL;
  const sentPage = new Set();

  function listingAsin() {
    const m = location.pathname.match(ASIN_RE);
    if (!m) return null;
    // must actually be a product page, not a redirect/search
    if (!document.getElementById('dp') && !document.getElementById('ppd') && !document.getElementById('productTitle')) return null;
    return m[1].toUpperCase();
  }

  function post(msg) {
    if (!ready || !frame) { queue.push(msg); return; }
    frame.contentWindow.postMessage(msg, new URL(siteBase).origin);
  }

  function applyOpen() {
    if (!host) return;
    host.style.transform = open ? 'translateX(0)' : `translateX(-${WIDTH}px)`;
    document.documentElement.style.marginLeft = open ? WIDTH + 'px' : '';
    tabBtn.textContent = open ? '‹' : 'FTC';
    tabBtn.style.writingMode = open ? 'horizontal-tb' : 'vertical-rl';
    tabBtn.style.fontSize = open ? '22px' : '12px';
    tabBtn.title = open ? 'Hide FTC' : 'Show FTC';
  }

  function build(asin) {
    host = document.createElement('div');
    host.id = 'ftc-sourcing-panel';
    Object.assign(host.style, { position: 'fixed', top: '0', left: '0', width: WIDTH + 'px', height: '100vh', zIndex: '2147483646', transition: 'transform .18s ease', display: 'block' });
    // closed shadow root: page scripts and other extensions can't find or remove the iframe inside
    const root = host.attachShadow({ mode: 'closed' });
    const wrap = document.createElement('div');
    Object.assign(wrap.style, { position: 'absolute', inset: '0', background: '#0e0f12', boxShadow: '4px 0 18px rgba(0,0,0,.18)' });
    frame = document.createElement('iframe');
    // load the FTC site straight into the panel (no extension page in between)
    // fresh URL every load so Chrome never reuses an old cached copy of the page
    frame.src = siteBase + '/?embed=1&q=' + encodeURIComponent(asin) + '&t=' + Date.now();
    frame.allow = 'clipboard-write';
    Object.assign(frame.style, { border: '0', width: '100%', height: '100%', display: 'block' });
    tabBtn = document.createElement('button');
    Object.assign(tabBtn.style, {
      position: 'absolute', right: '-34px', top: '120px', width: '34px', height: '64px', border: '0',
      borderRadius: '0 8px 8px 0', background: '#0e0f12', color: '#fff', font: '700 12px -apple-system,Segoe UI,sans-serif',
      cursor: 'pointer', boxShadow: '3px 0 10px rgba(0,0,0,.15)', padding: '0',
    });
    tabBtn.addEventListener('click', () => { open = !open; chrome.storage.local.set({ ftcOpen: open }); applyOpen(); });
    wrap.append(frame);
    root.append(wrap, tabBtn);
    document.documentElement.appendChild(host);
    applyOpen();
  }

  function destroy() {
    if (!host) return;
    host.remove(); host = frame = null; ready = false; queue = [];
    document.documentElement.style.marginLeft = '';
  }

  // Data only available on the page itself: "bought in past month" and seller names
  function boughtText() {
    const el = document.querySelector('#social-proofing-faceout-title-tk_bought');
    const t = el ? el.innerText : (document.getElementById('centerCol') || document.body).innerText;
    const m = t.match(/([\d.,]+\s*K?\s*\+)\s*bought in past month/i);
    return m ? m[1].replace(/\s+/g, '') : null;
  }
  async function sendPageData(asin) {
    if (sentPage.has(asin)) return;
    sentPage.add(asin);
    // Only reads text already on the page. Seller names + stock come from FTC's server,
    // so nothing here touches your Amazon session or opens the offers drawer.
    post({ type: 'ftc-page', asin, bought: boughtText() });
    setTimeout(() => { if (asin === currentAsin) post({ type: 'ftc-page', asin, bought: boughtText() }); }, 2500);
  }

  function tick() {
    const asin = listingAsin();
    if (!asin) { if (host) destroy(); currentAsin = null; return; }
    if (host && !host.isConnected) document.documentElement.appendChild(host); // put it back if something removed it
    if (asin === currentAsin) return;
    currentAsin = asin;
    if (!host) build(asin); else post({ type: 'ftc-lookup', q: asin });
    sendPageData(asin);
  }

  window.addEventListener('message', (e) => {
    if (!frame || e.source !== frame.contentWindow) return;
    if (e.data?.type === 'ftc-ready') { ready = true; queue.splice(0).forEach(post); }
  });
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === 'ftc-toggle' && host) { open = !open; chrome.storage.local.set({ ftcOpen: open }); applyOpen(); }
  });

  Promise.all([chrome.storage.local.get('ftcOpen'), chrome.storage.sync.get('siteUrl')]).then(([v, u]) => {
    open = v.ftcOpen !== false;
    siteBase = (u.siteUrl || FTC_DEFAULT_URL).replace(/\/+$/, '');
    tick();
    // Amazon changes the URL without reloading when you pick a variation
    setInterval(tick, 800);
  });
})();

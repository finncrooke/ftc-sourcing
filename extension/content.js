// FTC Sourcing — injects the FTC panel on Amazon UK product listing pages only.
// Keep this file thin: everything you see inside the panel is the FTC website, so most changes
// ship by deploying the site. Panel side/width also come from the site's Settings ('ftc-layout').
(() => {
  if (window.top !== window) return;
  const ASIN_RE = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?#]|$)/i;

  let host, wrap, frame, tabBtn, currentAsin = null, open = true, ready = false, queue = [];
  let siteBase = FTC_DEFAULT_URL;
  let layout = { side: 'left', width: 400 };
  const sentPage = new Set();
  // FTC logo, turned to read top-to-bottom for the collapsed tab
  const LOGO_D = 'M471,87 467,107 468,142 473,161 482,180 494,197 515,217 535,230 561,241 589,248 618,251 739,251 784,191 624,191 603,188 594,185 573,173 566,167 555,151 549,132 549,117 553,101 561,87Z M0,250 73,251 73,148 75,146 238,146 283,87 74,87 74,59 338,59 339,251 415,251 416,59 739,59 784,0 1,0Z';
  function logoSvg() {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 253 786');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '46');
    svg.style.display = 'block';
    svg.style.margin = '0 auto';
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', LOGO_D);
    path.setAttribute('fill', '#fff');
    path.setAttribute('fill-rule', 'evenodd');
    path.setAttribute('transform', 'rotate(90) translate(0 -253)');
    svg.appendChild(path);
    return svg;
  }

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

  function applyLayout() {
    if (!host) return;
    const L = layout.side === 'right';
    const W = Math.max(300, Math.min(700, Number(layout.width) || 400));
    Object.assign(host.style, { width: W + 'px', left: L ? '' : '0', right: L ? '0' : '' });
    wrap.style.boxShadow = L ? '-4px 0 18px rgba(0,0,0,.18)' : '4px 0 18px rgba(0,0,0,.18)';
    Object.assign(tabBtn.style, {
      left: L ? '-34px' : '', right: L ? '' : '-34px',
      borderRadius: L ? '8px 0 0 8px' : '0 8px 8px 0',
      boxShadow: L ? '-3px 0 10px rgba(0,0,0,.15)' : '3px 0 10px rgba(0,0,0,.15)',
    });
    host.style.transform = open ? 'translateX(0)' : `translateX(${L ? W : -W}px)`;
    const de = document.documentElement.style;
    de.marginLeft = !L && open ? W + 'px' : '';
    de.marginRight = L && open ? W + 'px' : '';
    tabBtn.textContent = open ? (L ? '›' : '‹') : '';
    if (!open) tabBtn.appendChild(logoSvg());
    tabBtn.style.fontSize = '22px';
    tabBtn.style.height = open ? '64px' : '72px';
    tabBtn.title = open ? 'Hide FTC' : 'Show FTC';
  }

  function build(asin) {
    host = document.createElement('div');
    host.id = 'ftc-sourcing-panel';
    Object.assign(host.style, { position: 'fixed', top: '0', height: '100vh', zIndex: '2147483646', transition: 'transform .18s ease', display: 'block' });
    // closed shadow root: page scripts and other extensions can't find or remove the iframe inside
    const root = host.attachShadow({ mode: 'closed' });
    wrap = document.createElement('div');
    Object.assign(wrap.style, { position: 'absolute', inset: '0', background: '#0e0f12' });
    frame = document.createElement('iframe');
    // the FTC site, loaded straight into the panel; fresh URL every load so Chrome never reuses a stale copy
    frame.src = siteBase + '/?embed=1&q=' + encodeURIComponent(asin) + '&t=' + Date.now();
    frame.allow = 'clipboard-write';
    Object.assign(frame.style, { border: '0', width: '100%', height: '100%', display: 'block' });
    tabBtn = document.createElement('button');
    Object.assign(tabBtn.style, {
      position: 'absolute', top: '120px', width: '34px', height: '64px', border: '0', padding: '0',
      background: '#0e0f12', color: '#fff', font: '700 12px -apple-system,Segoe UI,sans-serif', cursor: 'pointer',
    });
    tabBtn.addEventListener('click', () => { open = !open; chrome.storage.local.set({ ftcOpen: open }); applyLayout(); });
    wrap.append(frame);
    root.append(wrap, tabBtn);
    document.documentElement.appendChild(host);
    applyLayout();
  }

  function destroy() {
    if (!host) return;
    host.remove(); host = wrap = frame = null; ready = false; queue = [];
    document.documentElement.style.marginLeft = '';
    document.documentElement.style.marginRight = '';
  }

  // Only reads text already on the page. Seller names + stock come from FTC's server,
  // so nothing here touches your Amazon session.
  function boughtText() {
    const el = document.querySelector('#social-proofing-faceout-title-tk_bought');
    const t = el ? el.innerText : (document.getElementById('centerCol') || document.body).innerText;
    const m = t.match(/([\d.,]+\s*K?\s*\+)\s*bought in past month/i);
    return m ? m[1].replace(/\s+/g, '') : null;
  }
  function sendPageData(asin) {
    if (sentPage.has(asin)) return;
    sentPage.add(asin);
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
    const d = e.data || {};
    if (d.type === 'ftc-ready') { ready = true; queue.splice(0).forEach(post); }
    if (d.type === 'ftc-layout') {
      layout = { side: d.side === 'right' ? 'right' : 'left', width: Number(d.width) || 400 };
      chrome.storage.local.set({ ftcLayout: layout });
      applyLayout();
    }
  });
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === 'ftc-toggle' && host) { open = !open; chrome.storage.local.set({ ftcOpen: open }); applyLayout(); }
  });

  Promise.all([chrome.storage.local.get(['ftcOpen', 'ftcLayout']), chrome.storage.sync.get('siteUrl')]).then(([v, u]) => {
    open = v.ftcOpen !== false;
    if (v.ftcLayout) layout = v.ftcLayout;
    siteBase = (u.siteUrl || FTC_DEFAULT_URL).replace(/\/+$/, '');
    tick();
    // Amazon changes the URL without reloading when you pick a variation
    setInterval(tick, 800);
  });
})();

// Injects the FTC panel on Amazon UK product listing pages only.
(() => {
  if (window.top !== window) return;
  const AMAZON_ID = 'A3P5ROKL5A1OLE';
  const WIDTH = 400;
  const ASIN_RE = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?#]|$)/i;

  let host, frame, tabBtn, currentAsin = null, open = true, ready = false, queue = [];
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
    frame.contentWindow.postMessage(msg, new URL(frame.src).origin);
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
    Object.assign(host.style, {
      position: 'fixed', top: '0', left: '0', width: WIDTH + 'px', height: '100vh', zIndex: '2147483646',
      background: '#0e0f12', boxShadow: '4px 0 18px rgba(0,0,0,.18)', transition: 'transform .18s ease',
    });
    frame = document.createElement('iframe');
    frame.src = chrome.runtime.getURL('frame.html') + '?asin=' + asin;
    frame.allow = 'clipboard-write';
    Object.assign(frame.style, { border: '0', width: '100%', height: '100%', display: 'block' });
    tabBtn = document.createElement('button');
    Object.assign(tabBtn.style, {
      position: 'absolute', right: '-34px', top: '120px', width: '34px', height: '64px', border: '0',
      borderRadius: '0 8px 8px 0', background: '#0e0f12', color: '#fff', font: '700 12px -apple-system,Segoe UI,sans-serif',
      cursor: 'pointer', boxShadow: '3px 0 10px rgba(0,0,0,.15)',
    });
    tabBtn.addEventListener('click', () => { open = !open; chrome.storage.local.set({ ftcOpen: open }); applyOpen(); });
    host.append(tabBtn, frame);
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
  // Amazon's "All offers" drawer: seller names + max order quantity per offer (= stock, capped at 30)
  function parseAod(html) {
    const d = new DOMParser().parseFromString(html, 'text/html');
    const rows = [];
    d.querySelectorAll('#aod-pinned-offer, #aod-offer').forEach((o) => {
      const a = o.querySelector('#aod-offer-soldBy a');
      const name = (o.querySelector('#aod-offer-soldBy a, #aod-offer-soldBy .a-col-right span') || {}).textContent?.trim() || '';
      let id = a ? (a.getAttribute('href') || '').match(/seller=([A-Z0-9]+)/)?.[1] : null;
      if (!id && /^amazon(\.co\.uk)?$/i.test(name)) id = AMAZON_ID;
      let atc = {};
      try { atc = JSON.parse(o.querySelector('[data-aod-atc-action]')?.dataset.aodAtcAction || '{}'); } catch {}
      const lbl = [...o.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).find((t) => /and price £/.test(t)) || '';
      const pm = lbl.match(/and price £\s?([\d,]+\.\d{2})/);
      if (id) rows.push({ id, name, price: pm ? parseFloat(pm[1].replace(/,/g, '')) : null, max: atc.maxQty != null ? Number(atc.maxQty) : null });
    });
    return rows;
  }
  async function aodData(asin) {
    const seen = new Set(), offers = [];
    for (let pg = 1; pg <= 4; pg++) {
      try {
        const r = await fetch(`/gp/product/ajax/aodAjaxMain/?asin=${asin}&pc=dp&experienceId=aodAjaxMain&pageno=${pg}`, { credentials: 'include' });
        const rows = parseAod(await r.text());
        let added = 0;
        for (const x of rows) { const k = x.id + '|' + x.price; if (!seen.has(k)) { seen.add(k); offers.push(x); added++; } }
        if (added === 0 || rows.length < 10) break;
      } catch { break; }
    }
    const sellers = {};
    offers.forEach((x) => { if (x.name) sellers[x.id] = x.id === AMAZON_ID ? 'Amazon' : x.name; });
    return { sellers, stock: offers.map(({ id, price, max }) => ({ id, price, max })) };
  }
  async function sendPageData(asin) {
    if (sentPage.has(asin)) return;
    sentPage.add(asin);
    post({ type: 'ftc-page', asin, bought: boughtText() });
    const { sellers, stock } = await aodData(asin);
    if (asin === currentAsin) post({ type: 'ftc-page', asin, bought: boughtText(), sellers, stock });
  }

  function tick() {
    const asin = listingAsin();
    if (!asin) { if (host) destroy(); currentAsin = null; return; }
    if (asin === currentAsin) return;
    currentAsin = asin;
    if (!host) build(asin); else post({ type: 'ftc-lookup', q: asin });
    sendPageData(asin);
  }

  window.addEventListener('message', (e) => {
    if (!frame || e.source !== frame.contentWindow) return;
    if (e.data?.type === 'ftc-frame-ready') { ready = true; queue.splice(0).forEach(post); }
  });
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === 'ftc-toggle' && host) { open = !open; chrome.storage.local.set({ ftcOpen: open }); applyOpen(); }
  });

  chrome.storage.local.get('ftcOpen').then((v) => {
    open = v.ftcOpen !== false;
    tick();
    // Amazon changes the URL without reloading when you pick a variation
    setInterval(tick, 800);
  });
})();

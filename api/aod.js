import { checkAuth } from './_sp.js';

// GET /api/aod?asin=B0...
// Server-side read of Amazon's "All offers" drawer for seller names and max order qty (stock, capped at 30).
// Amazon often blocks datacenter IPs; the Chrome extension reads the same data from your own browser,
// so this is only a fallback for the web app.
const AMAZON_ID = 'A3P5ROKL5A1OLE';
const cache = new Map(); // asin -> {at, data}

const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export function parseAodHtml(html) {
  // keep the separator so we know which block is the pinned (Buy Box) offer
  const parts = html.split(/(id="aod-(?:pinned-)?offer")/).slice(1);
  const rows = [];
  for (let i = 0; i < parts.length; i += 2) {
    const pinned = parts[i].includes('pinned');
    const chunk = parts[i + 1] || '';
    const soldIdx = chunk.indexOf('aod-offer-soldBy');
    const sold = soldIdx >= 0 ? chunk.slice(soldIdx, soldIdx + 2500) : '';
    const link = sold.match(/<a[^>]*href="[^"]*seller=([A-Z0-9]+)[^"]*"[^>]*>\s*([^<]+?)\s*</);
    let id = link ? link[1] : null;
    let name = link ? unescape(link[2]) : null;
    if (!id) {
      const span = sold.match(/a-col-right[\s\S]*?<span[^>]*>\s*([^<]+?)\s*</);
      if (span && /^amazon(\.co\.uk)?$/i.test(span[1].trim())) { id = AMAZON_ID; name = 'Amazon'; }
    }
    const atcM = chunk.match(/data-aod-atc-action="([^"]+)"/);
    let max = null;
    if (atcM) { try { max = JSON.parse(unescape(atcM[1])).maxQty ?? null; } catch {} }
    // the basket button's label carries the offer price ("…from seller X and price £21.58")
    const pm = chunk.match(/and price £\s?([\d,]+\.\d{2})/);
    if (id) rows.push({ id, name, pinned, price: pm ? parseFloat(pm[1].replace(/,/g, '')) : null, max: max != null ? Number(max) : null });
  }
  return rows;
}

async function fetchPage(asin, pg) {
  const r = await fetch(`https://www.amazon.co.uk/gp/product/ajax/aodAjaxMain/?asin=${asin}&pc=dp&experienceId=aodAjaxMain&pageno=${pg}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept': 'text/html,*/*',
      'Accept-Language': 'en-GB,en;q=0.9',
    },
  });
  const html = await r.text();
  const blocked = r.status >= 400 || /captcha|api-services-support@amazon\.com|Robot Check/i.test(html.slice(0, 5000));
  return { status: r.status, blocked, rows: blocked ? [] : parseAodHtml(html) };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!checkAuth(req, res)) return;
  const asin = String(req.query.asin || '').toUpperCase();
  if (!/^[A-Z0-9]{10}$/.test(asin)) return res.status(400).json({ error: 'asin required' });
  const hit = cache.get(asin);
  if (hit && Date.now() - hit.at < 10 * 60e3) return res.json({ ...hit.data, cached: true });
  try {
    const seen = new Set(), offers = [];
    let blocked = false, status = 0;
    for (let pg = 1; pg <= 3; pg++) {
      const p = await fetchPage(asin, pg);
      status = p.status;
      if (p.blocked) { blocked = pg === 1; break; }
      let added = 0;
      for (const x of p.rows) { const k = x.id + '|' + x.price; if (!seen.has(k)) { seen.add(k); offers.push(x); added++; } }
      if (added === 0 || p.rows.length < 10) break;
    }
    const sellers = {};
    offers.forEach((x) => { if (x.name) sellers[x.id] = x.name; });
    const data = { blocked, status, sellers, stock: offers.map(({ id, price, max, pinned }) => ({ id, price, max, pinned })) };
    if (!blocked && offers.length) cache.set(asin, { at: Date.now(), data });
    res.json(data);
  } catch (e) {
    res.status(502).json({ error: e.message, blocked: true });
  }
}

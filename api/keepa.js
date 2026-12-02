import { checkAuth } from './_sp.js';

// GET /api/keepa?asin=B0...  ->  { configured, monthlySold, tokensLeft, cached, at }
// GET /api/keepa?asin=B0...&stock=1  ->  also { stock: [{ id, price, max }] } from Keepa's offers (cached 1h)
// Keepa's "monthlySold" = Amazon's "X+ bought in past month" figure, tracked by Keepa.
// 1 token per product (no history/stats/offers requested). Results cached 12h in Upstash
// so the phone, laptop and Chrome panel share them.
const KEY = process.env.KEEPA_API_KEY;
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 12 * 3600;
const mem = new Map();

async function kv(cmd) {
  if (!KV_URL || !KV_TOKEN) return null;
  try {
    const r = await fetch(KV_URL, { method: 'POST', headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
    return (await r.json()).result ?? null;
  } catch { return null; }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!checkAuth(req, res)) return;
  if (!KEY) return res.json({ configured: false });
  const asin = String(req.query.asin || '').toUpperCase();
  if (!/^[A-Z0-9]{10}$/.test(asin)) return res.status(400).json({ error: 'asin required' });

  const withStock = req.query.stock === '1';
  const ck = (withStock ? 'ftc:keepastock:' : 'ftc:keepa:') + asin;
  const ttl = withStock ? 3600 : TTL;
  const hit = mem.get(ck) || JSON.parse((await kv(['GET', ck])) || 'null');
  if (hit && Date.now() - hit.at < ttl * 1000) return res.json({ configured: true, ...hit, cached: true });

  try {
    // stock mode: live offers + Keepa's stock check (costs several tokens; Keepa caps stock at 10)
    const extra = withStock ? '&offers=20&only-live-offers=1&stock=1' : '';
    const url = `https://api.keepa.com/product?key=${encodeURIComponent(KEY)}&domain=2&asin=${asin}&history=0${extra}`;
    const r = await fetch(url);
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 || (j.tokensLeft != null && j.tokensLeft < 0 && !j.products)) {
      return res.json({ configured: true, error: 'tokens', tokensLeft: j.tokensLeft ?? 0, refillIn: j.refillIn ?? null });
    }
    if (!r.ok || j.error) return res.status(502).json({ configured: true, error: j.error?.message || j.error?.type || 'Keepa error ' + r.status });
    const p = (j.products || [])[0] || {};
    const data = { monthlySold: p.monthlySold > 0 ? p.monthlySold : null, at: Date.now(), tokensLeft: j.tokensLeft ?? null };
    if (withStock) data.stock = keepaStock(p);
    mem.set(ck, data);
    kv(['SET', ck, JSON.stringify(data), 'EX', ttl]);
    res.json({ configured: true, ...data, cached: false });
  } catch (e) {
    res.status(502).json({ configured: true, error: e.message });
  }
}

// Keepa offer -> { id, price, max } in the same shape as the offers-drawer stock
function keepaStock(p) {
  const offers = p.offers || [];
  const live = Array.isArray(p.liveOffersOrder) ? p.liveOffersOrder.map((i) => offers[i]).filter(Boolean) : offers;
  const out = [];
  for (const o of live) {
    if (!o || o.condition !== 1 || !o.sellerId) continue; // new only
    const oc = o.offerCSV || [];
    const price = oc.length >= 3 ? oc[oc.length - 2] + Math.max(0, oc[oc.length - 1]) : null;
    const sc = o.stockCSV || [];
    const max = sc.length >= 2 && sc[sc.length - 1] >= 0 ? sc[sc.length - 1] : null;
    out.push({ id: o.sellerId, price: price != null && price > 0 ? price / 100 : null, max, keepa: true });
  }
  return out;
}

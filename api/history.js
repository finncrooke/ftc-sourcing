import { checkAuth } from './_sp.js';

// Shared lookup history + cost prices across phone, laptop and the Chrome panel.
// Uses Upstash Redis (Vercel → Storage → Upstash for Redis → Connect to this project).
// GET  /api/history                 -> { configured, items:[...], costs:{asin:{cost,costVat}} }
// POST /api/history {item}          -> adds/updates one history entry
// POST /api/history {cost:{asin,cost,costVat}} -> saves a cost price
// POST /api/history {clear:true}    -> clears history
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const H_KEY = 'ftc:history', C_KEY = 'ftc:costs', MAX = 150;

async function redis(cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const getJson = async (k, d) => { const v = await redis(['GET', k]); try { return v ? JSON.parse(v) : d; } catch { return d; } };
const setJson = (k, v) => redis(['SET', k, JSON.stringify(v)]);

function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((res) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => { try { res(JSON.parse(d || '{}')); } catch { res({}); } }); });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!checkAuth(req, res)) return;
  if (!URL_ || !TOKEN) return res.json({ configured: false, items: [], costs: {} });
  try {
    if (req.method === 'GET') {
      const [items, costs] = await Promise.all([getJson(H_KEY, []), getJson(C_KEY, {})]);
      return res.json({ configured: true, items, costs });
    }
    const body = await readBody(req);
    if (body.clear) { await setJson(H_KEY, []); return res.json({ ok: true }); }
    if (body.item && /^[A-Z0-9]{10}$/.test(body.item.asin || '')) {
      const it = body.item;
      const clean = {
        asin: it.asin, title: String(it.title || '').slice(0, 300), image: it.image || null,
        bsr: it.bsr || null, category: it.category || '', checkedAt: Number(it.checkedAt) || Date.now(),
        sale: it.sale ?? null, profit: it.profit ?? null, roi: it.roi ?? null,
      };
      const list = (await getJson(H_KEY, [])).filter((x) => x.asin !== clean.asin);
      list.unshift(clean);
      list.sort((a, b) => b.checkedAt - a.checkedAt);
      await setJson(H_KEY, list.slice(0, MAX));
    }
    if (body.cost && /^[A-Z0-9]{10}$/.test(body.cost.asin || '')) {
      const costs = await getJson(C_KEY, {});
      costs[body.cost.asin] = { cost: String(body.cost.cost ?? ''), costVat: body.cost.costVat === 'ex' ? 'ex' : 'inc', at: Date.now() };
      await setJson(C_KEY, costs);
    }
    res.json({ ok: true });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}

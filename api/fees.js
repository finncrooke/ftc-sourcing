import { checkAuth, hasCredentials, getFees } from './_sp.js';
import { demoFee } from './_demo.js';

// GET /api/fees?asin=B0...&prices=19.99,21.5
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const asin = (req.query.asin || '').toUpperCase();
  const prices = String(req.query.prices || '').split(',').map(Number).filter((n) => n > 0);
  if (req.query.demo === '1') return res.json({ fees: prices.map(demoFee) });
  if (!checkAuth(req, res)) return;
  if (!hasCredentials()) return res.status(500).json({ error: 'SP-API credentials missing' });
  if (!asin || !prices.length) return res.status(400).json({ error: 'asin and prices required' });
  try {
    const fees = await getFees(asin, prices);
    res.json({ fees: fees.filter((f) => !f.error) });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}

import { checkAuth, hasCredentials } from './_sp.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!checkAuth(req, res)) return;
  res.json({ ok: true, credentials: hasCredentials(), sellerId: !!process.env.SELLER_ID });
}

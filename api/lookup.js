import {
  checkAuth, hasCredentials, getCatalogItem, searchCatalog, normaliseCatalog,
  getOffers, getFees, getRestrictions, getInboundEligibility,
} from './_sp.js';
import { demoProduct } from './_demo.js';

const ASIN_RE = /^(B0[A-Z0-9]{8}|\d{9}[\dX])$/i;

function parseQuery(raw) {
  const q = (raw || '').trim();
  const m = q.match(/(?:\/dp\/|\/gp\/product\/|\/product\/|asin=)([A-Z0-9]{10})/i);
  if (m) return { kind: 'asin', value: m[1].toUpperCase() };
  if (ASIN_RE.test(q) && /[A-Z]/i.test(q.slice(0, 2))) return { kind: 'asin', value: q.toUpperCase() };
  const digits = q.replace(/[\s-]/g, '');
  if (/^\d{8,14}$/.test(digits)) {
    if (digits.length === 10) return { kind: 'asin', value: digits }; // ISBN-10 is the ASIN for books
    const type = digits.length === 12 ? 'UPC' : digits.length === 13 && /^97[89]/.test(digits) ? 'ISBN' : 'EAN';
    return { kind: 'code', type, value: digits };
  }
  return { kind: 'keywords', value: q };
}

async function settle(p) {
  try { return { ok: true, value: await p }; } catch (e) { return { ok: false, error: e.message }; }
}

export async function buildProduct(asin) {
  const [cat, offers, restr, inbound] = await Promise.all([
    settle(getCatalogItem(asin).then(normaliseCatalog)),
    settle(getOffers(asin)),
    settle(getRestrictions(asin)),
    settle(getInboundEligibility(asin)),
  ]);
  if (!cat.ok) throw new Error('Catalog lookup failed: ' + cat.error);
  const o = offers.ok ? offers.value : { offers: [], total: 0, counts: { AMZ: 0, FBA: 0, FBM: 0 }, buyBoxPrice: null };
  const refPrice = o.buyBoxPrice || o.offers[0]?.price || o.listPrice || 10;
  const prices = [refPrice, ...o.offers.map((x) => x.price)];
  // probe just above the £20 Low-Price FBA threshold so the app can tell if the low-price rate applies
  if (prices.some((x) => x <= 20)) prices.splice(1, 0, 20.01);
  const fees = await settle(getFees(asin, prices));
  return {
    ...cat.value,
    bsr: cat.value.bsr ?? o.salesRank ?? null,
    offers: o,
    fees: fees.ok ? fees.value.filter((f) => !f.error) : [],
    restrictions: restr.ok ? restr.value : { status: 'unknown', note: restr.error },
    inbound: inbound.ok ? inbound.value : { eligible: null, note: inbound.error },
    errors: {
      offers: offers.ok ? null : offers.error,
      fees: fees.ok ? null : fees.error,
      restrictions: restr.ok ? null : restr.error,
      inbound: inbound.ok ? null : inbound.error,
    },
    me: process.env.SELLER_ID || null,
    checkedAt: Date.now(),
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const raw = req.query.q || '';
  if (raw.trim().toLowerCase() === 'demo') return res.json({ type: 'product', product: demoProduct() });
  if (!checkAuth(req, res)) return;
  if (!hasCredentials()) return res.status(500).json({ error: 'SP-API credentials are missing on the server (LWA_CLIENT_ID, LWA_CLIENT_SECRET, LWA_REFRESH_TOKEN). Try "demo" to preview.' });
  if (!raw.trim()) return res.status(400).json({ error: 'Enter an ASIN, barcode, Amazon link or keywords' });

  const q = parseQuery(raw);
  try {
    if (q.kind === 'asin') return res.json({ type: 'product', product: await buildProduct(q.value) });

    const j = await searchCatalog(q.kind === 'code'
      ? { identifiers: q.value, identifiersType: q.type }
      : { keywords: q.value });
    let items = (j.items || []).map(normaliseCatalog);
    // EAN-13 starting with 0 is often stored as a 12-digit UPC — retry
    if (!items.length && q.kind === 'code' && q.value.length === 13 && q.value.startsWith('0')) {
      const j2 = await searchCatalog({ identifiers: q.value.slice(1), identifiersType: 'UPC' });
      items = (j2.items || []).map(normaliseCatalog);
    }
    if (!items.length) return res.status(404).json({ error: 'No Amazon UK listing found for ' + q.value });
    if (items.length === 1) return res.json({ type: 'product', product: await buildProduct(items[0].asin) });
    return res.json({ type: 'list', query: q.value, items });
  } catch (e) {
    return res.status(e.status && e.status < 500 ? e.status : 502).json({ error: e.message });
  }
}


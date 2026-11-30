// Shared SP-API helpers. Files starting with "_" are not exposed as routes on Vercel.

export const MARKETPLACE_ID = 'A1F83G8C2ARO7P'; // amazon.co.uk
export const AMAZON_UK_SELLER_ID = 'A3P5ROKL5A1OLE';
const ENDPOINT = 'https://sellingpartnerapi-eu.amazon.com';

let tokenCache = { token: null, exp: 0 };

export function hasCredentials() {
  return !!(process.env.LWA_CLIENT_ID && process.env.LWA_CLIENT_SECRET && process.env.LWA_REFRESH_TOKEN);
}

export function checkAuth(req, res) {
  const key = req.headers['x-ftc-key'] || '';
  const pw = process.env.APP_PASSWORD;
  if (!pw) {
    res.status(500).json({ error: 'APP_PASSWORD is not set on the server. Add it in Vercel → Settings → Environment Variables, then redeploy.' });
    return false;
  }
  if (key !== pw) {
    res.status(401).json({ error: 'Wrong password' });
    return false;
  }
  return true;
}

async function accessToken() {
  if (tokenCache.token && Date.now() < tokenCache.exp) return tokenCache.token;
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: process.env.LWA_REFRESH_TOKEN,
    client_id: process.env.LWA_CLIENT_ID,
    client_secret: process.env.LWA_CLIENT_SECRET,
  });
  const r = await fetch('https://api.amazon.com/auth/o2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const j = await r.json();
  if (!r.ok) throw new Error('LWA token error: ' + (j.error_description || j.error || r.status));
  tokenCache = { token: j.access_token, exp: Date.now() + (j.expires_in - 120) * 1000 };
  return j.access_token;
}

export async function sp(path, { method = 'GET', query, body, retries = 2 } = {}) {
  const token = await accessToken();
  const url = new URL(ENDPOINT + path);
  if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) url.searchParams.set(k, v);
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, {
      method,
      headers: { 'x-amz-access-token': token, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 429 && attempt < retries) {
      await new Promise((res) => setTimeout(res, 1200 * (attempt + 1)));
      continue;
    }
    const text = await r.text();
    let j;
    try { j = text ? JSON.parse(text) : {}; } catch { j = { raw: text }; }
    if (!r.ok) {
      const msg = j.errors?.map((e) => `${e.code}: ${e.message}`).join('; ') || `HTTP ${r.status}`;
      const err = new Error(msg);
      err.status = r.status;
      throw err;
    }
    return j;
  }
}

// ---------- Catalog ----------
const INCLUDED = 'summaries,attributes,dimensions,identifiers,images,salesRanks,relationships,productTypes';

export async function getCatalogItem(asin) {
  return sp(`/catalog/2022-04-01/items/${asin}`, {
    query: { marketplaceIds: MARKETPLACE_ID, includedData: INCLUDED },
  });
}

export async function searchCatalog({ identifiers, identifiersType, keywords }) {
  return sp('/catalog/2022-04-01/items', {
    query: {
      marketplaceIds: MARKETPLACE_ID,
      includedData: 'summaries,images,salesRanks,identifiers',
      identifiers,
      identifiersType,
      keywords,
      pageSize: 20,
    },
  });
}

function toCm(d) {
  if (!d) return null;
  const v = d.value, u = (d.unit || '').toLowerCase();
  if (u.startsWith('centi')) return v;
  if (u.startsWith('milli')) return v / 10;
  if (u.startsWith('inch')) return v * 2.54;
  if (u === 'meters') return v * 100;
  return v;
}
function toKg(w) {
  if (!w) return null;
  const v = w.value, u = (w.unit || '').toLowerCase();
  if (u.startsWith('kilo')) return v;
  if (u.startsWith('gram')) return v / 1000;
  if (u.startsWith('pound')) return v * 0.453592;
  if (u.startsWith('ounce')) return v * 0.0283495;
  return v;
}

export function normaliseCatalog(item) {
  const s = item.summaries?.[0] || {};
  const imgs = item.images?.[0]?.images || [];
  const main = imgs.filter((i) => i.variant === 'MAIN').sort((a, b) => b.width - a.width)[0] || imgs[0];
  const ids = item.identifiers?.[0]?.identifiers || [];
  const ean = ids.find((i) => i.identifierType === 'EAN')?.identifier || ids.find((i) => i.identifierType === 'UPC')?.identifier || null;
  const sr = item.salesRanks?.[0] || {};
  const disp = sr.displayGroupRanks?.[0];
  const cls = sr.classificationRanks?.[0];
  const pkg = item.dimensions?.[0]?.package || null;
  const attrs = item.attributes || {};
  let dims = null;
  if (pkg?.length && pkg?.width && pkg?.height) {
    dims = { l: toCm(pkg.length), w: toCm(pkg.width), h: toCm(pkg.height), kg: toKg(pkg.weight) };
  } else if (attrs.item_package_dimensions?.[0]) {
    const p = attrs.item_package_dimensions[0];
    dims = { l: toCm(p.length), w: toCm(p.width), h: toCm(p.height), kg: toKg(attrs.item_package_weight?.[0]) };
  }
  const rels = item.relationships?.[0]?.relationships || [];
  const variation = rels.find((r) => r.type === 'VARIATION');
  const dg = attrs.supplier_declared_dg_hz_regulation?.map((x) => x.value) || [];
  return {
    asin: item.asin,
    title: s.itemName || '',
    brand: s.brand || s.brandName || '',
    manufacturer: s.manufacturer || '',
    image: main?.link || null,
    ean,
    productType: item.productTypes?.[0]?.productType || s.productType || '',
    category: disp?.title || s.websiteDisplayGroupName || '',
    categoryGroup: disp?.websiteDisplayGroup || s.websiteDisplayGroup || '',
    bsr: disp?.rank || null,
    subCategory: cls ? { title: cls.title, rank: cls.rank } : null,
    dims,
    variations: variation ? { parents: variation.parentAsins || [], children: (variation.childAsins || []).length } : null,
    dgRegulation: dg,
    batteries: attrs.batteries_required?.[0]?.value || attrs.batteries_included?.[0]?.value || false,
  };
}

// ---------- Offers ----------
export async function getOffers(asin) {
  const j = await sp(`/products/pricing/v0/items/${asin}/offers`, {
    query: { MarketplaceId: MARKETPLACE_ID, ItemCondition: 'New' },
  });
  const p = j.payload || {};
  const offers = (p.Offers || []).map((o) => {
    const price = (o.ListingPrice?.Amount || 0) + (o.Shipping?.Amount || 0);
    const isAmazon = o.SellerId === AMAZON_UK_SELLER_ID;
    return {
      sellerId: o.SellerId,
      type: isAmazon ? 'AMZ' : o.IsFulfilledByAmazon ? 'FBA' : 'FBM',
      price: Math.round(price * 100) / 100,
      buyBox: !!o.IsBuyBoxWinner,
      mine: !!o.MyOffer || (!!process.env.SELLER_ID && o.SellerId === process.env.SELLER_ID),
      prime: !!(o.PrimeInformation?.IsPrime || o.IsFulfilledByAmazon),
      feedbackPct: o.SellerFeedbackRating?.SellerPositiveFeedbackRating ?? null,
      feedbackCount: o.SellerFeedbackRating?.FeedbackCount ?? null,
    };
  }).sort((a, b) => a.price - b.price || (b.buyBox - a.buyBox));
  // Amazon sometimes returns the same seller twice at one price; keep one (the Buy Box copy if present)
  const seen = new Set();
  const deduped = offers.filter((o) => { const k = o.sellerId + '|' + o.price + '|' + o.type; if (seen.has(k)) return false; seen.add(k); return true; });
  const s = p.Summary || {};
  const bb = (s.BuyBoxPrices || []).find((b) => (b.condition || '').toLowerCase() === 'new') || s.BuyBoxPrices?.[0];
  const counts = { AMZ: 0, FBA: 0, FBM: 0 };
  for (const n of s.NumberOfOffers || []) {
    if ((n.condition || '').toLowerCase() !== 'new') continue;
    if (n.fulfillmentChannel === 'Amazon') counts.FBA += n.OfferCount; else counts.FBM += n.OfferCount;
  }
  if (deduped.some((o) => o.type === 'AMZ')) { counts.AMZ = 1; counts.FBA = Math.max(0, counts.FBA - 1); }
  return {
    offers: deduped,
    total: s.TotalOfferCount ?? offers.length,
    counts,
    buyBoxPrice: bb ? Math.round(((bb.LandedPrice?.Amount) ?? (bb.ListingPrice?.Amount || 0)) * 100) / 100 : null,
    listPrice: s.ListPrice?.Amount ?? null,
    salesRank: s.SalesRankings?.[0]?.Rank ?? null,
  };
}

// ---------- Fees ----------
function parseFeeResult(r) {
  const est = r.FeesEstimate;
  if (!est) return { error: r.Error?.Message || 'No estimate' };
  const out = { referral: 0, fba: 0, closing: 0, other: 0, tax: 0, total: est.TotalFeesEstimate?.Amount ?? 0 };
  for (const f of est.FeeDetailList || []) {
    const amt = f.FeeAmount?.Amount ?? 0;
    const tax = f.TaxAmount?.Amount ?? 0;
    out.tax += tax;
    if (f.FeeType === 'ReferralFee') out.referral += amt;
    else if (f.FeeType === 'FBAFees' || f.FeeType === 'FBAPerUnitFulfillmentFee') out.fba += amt;
    else if (f.FeeType === 'VariableClosingFee' || f.FeeType === 'PerItemFee' || f.FeeType === 'FixedClosingFee') out.closing += amt;
    else out.other += amt;
  }
  return out;
}

// prices: array of numbers. Returns [{price, referral, fba, closing, other, tax}]
export async function getFees(asin, prices) {
  const uniq = [...new Set(prices.filter((p) => p > 0).map((p) => Math.round(p * 100) / 100))].slice(0, 20);
  if (!uniq.length) return [];
  const body = uniq.map((price, i) => ({
    IdType: 'ASIN',
    IdValue: asin,
    FeesEstimateRequest: {
      MarketplaceId: MARKETPLACE_ID,
      IsAmazonFulfilled: true,
      PriceToEstimateFees: { ListingPrice: { CurrencyCode: 'GBP', Amount: price }, Shipping: { CurrencyCode: 'GBP', Amount: 0 } },
      Identifier: `p${i}`,
    },
  }));
  const j = await sp('/products/fees/v0/feesEstimate', { method: 'POST', body });
  const arr = Array.isArray(j) ? j : j.payload || [];
  return arr.map((r) => {
    const idx = Number((r.FeesEstimateIdentifier?.SellerInputIdentifier || 'p0').slice(1));
    return { price: uniq[idx], ...parseFeeResult(r) };
  });
}

// ---------- Eligibility ----------
export async function getRestrictions(asin) {
  const sellerId = process.env.SELLER_ID;
  if (!sellerId) return { status: 'unknown', note: 'SELLER_ID not set' };
  const j = await sp('/listings/2021-08-01/restrictions', {
    query: { asin, sellerId, marketplaceIds: MARKETPLACE_ID, conditionType: 'new_new', reasonLocale: 'en_GB' },
  });
  const reasons = (j.restrictions || []).flatMap((r) => r.reasons || []);
  if (!reasons.length) return { status: 'eligible', reasons: [] };
  const codes = reasons.map((r) => r.reasonCode);
  const status = codes.includes('NOT_ELIGIBLE') ? 'not_eligible' : codes.includes('APPROVAL_REQUIRED') ? 'approval' : 'restricted';
  return {
    status,
    reasons: reasons.map((r) => ({ code: r.reasonCode, message: r.message, link: r.links?.[0]?.resource || null })),
  };
}

export async function getInboundEligibility(asin) {
  const j = await sp('/fba/inbound/v1/eligibility/itemPreview', {
    query: { asin, program: 'INBOUND', marketplaceIds: MARKETPLACE_ID },
  });
  const p = j.payload || {};
  return { eligible: !!p.isEligibleForProgram, reasons: p.ineligibilityReasonList || [] };
}

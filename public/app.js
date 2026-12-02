/* FTC Sourcing — single-page app. No build step. */
(() => {
'use strict';

// ---------------- utils ----------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const money = (n) => (n == null || !isFinite(n)) ? '—' : (n < 0 ? '-£ ' : '£ ') + Math.abs(n).toFixed(2);
const pct = (n) => (n == null || !isFinite(n)) ? '—' : n.toFixed(2) + '%';
const num = (n) => n == null ? '—' : Number(n).toLocaleString('en-GB');
const short = (n) => n == null ? '—' : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'm' : n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n);
function ago(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return m + (m === 1 ? ' minute ago' : ' minutes ago');
  const h = Math.round(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
  const d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago');
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}
function copy(text) {
  navigator.clipboard?.writeText(text).then(() => toast('Copied'), () => toast('Copy failed'));
}

const LOGO = document.querySelector('.brand .logo').outerHTML;
const ICON = {
  box: '<svg viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 11h10.2L20 8H7"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3"/></svg>',
  calc: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h.01M12 11h.01M16 11h.01M8 14.5h.01M12 14.5h.01M16 14.5h.01M8 18h.01M12 18h.01M16 18h.01"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
  scan: '<svg viewBox="0 0 24 24"><path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4"/><path d="M7 8v8M10 8v8M12.5 8v8M15 8v8M17 8v8"/></svg>',
};

// ---------------- settings ----------------
const DEFAULTS = {
  key: '', minRoi: 20, minProfit: 3, vatOnFees: true, autoDecimal: true, dst: 2, prep: 0, inbound: 0, fbmShip: 3.5,
  storageOff: 0.78, storagePeak: 1.2, ipBrands: '', costVat: 'inc', defaultMode: 'FBA', v: 2,
  panelSide: 'left', panelWidth: 400,
};
const SAVED = LS.get('ftc_settings', {});
let S = { ...DEFAULTS, ...SAVED };
const saveSettings = () => LS.set('ftc_settings', S);
if (Object.keys(SAVED).length && (SAVED.v || 1) < 2) { if (S.minRoi === 17) S.minRoi = 20; S.dst = 2; S.v = 2; saveSettings(); }

const params = new URLSearchParams(location.search);
const EMBED = params.get('embed') === '1';
if (EMBED) document.body.classList.add('embed');
// Home-screen app (iOS "Add to Home Screen" / Android install)
const STANDALONE = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
if (STANDALONE) document.body.classList.add('app');
if (!EMBED && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

// ---------------- API ----------------
async function api(path) {
  const r = await fetch(path, { headers: { 'x-ftc-key': S.key } });
  let j;
  try { j = await r.json(); } catch { j = { error: 'Bad response from server (' + r.status + ')' }; }
  if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.status = r.status; throw e; }
  return j;
}

// ---------------- shared history (server) ----------------
async function apiPost(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'x-ftc-key': S.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json().catch(() => ({}));
}
let SYNC = { configured: null, items: [] };
async function loadSync() {
  if (!S.key) return;
  try {
    const j = await api('/api/history');
    SYNC = { configured: !!j.configured, items: j.items || [] };
    if (j.costs) {
      const m = costMem();
      for (const [a, c] of Object.entries(j.costs)) if (!m[a] || (c.at && (!m[a].at || c.at > m[a].at))) m[a] = c;
      LS.set('ftc_costs', m);
    }
    if (currentView === 'home') viewHome();
    else if (currentView === 'history') viewHistory();
  } catch {}
}
function syncItem(p) {
  if (!S.key || p.demo || SYNC.configured === false) return;
  const r = (typeof calc === 'function' && P === p) ? calc(parseFloat(I.sale)) : null;
  const item = { asin: p.asin, title: p.title, image: p.image, bsr: p.bsr, category: p.category, checkedAt: Date.now(),
    sale: r ? r.sale : null, profit: r && parseFloat(I.cost) > 0 ? +r.profit.toFixed(2) : null, roi: r && r.roi != null && parseFloat(I.cost) > 0 ? +r.roi.toFixed(1) : null };
  const i = SYNC.items.findIndex((x) => x.asin === p.asin);
  if (i >= 0) SYNC.items.splice(i, 1);
  SYNC.items.unshift(item);
  apiPost('/api/history', { item }).catch(() => {});
}
// local history (full product data) + shared history from other devices, newest first
function mergedHistory() {
  const local = getHistory();
  const seen = new Set(local.map((x) => x.asin));
  const remote = SYNC.items.filter((x) => !seen.has(x.asin));
  const byAsin = Object.fromEntries(SYNC.items.map((x) => [x.asin, x]));
  return [...local.map((x) => ({ ...(byAsin[x.asin] || {}), ...x, checkedAt: Math.max(x.checkedAt || 0, byAsin[x.asin]?.checkedAt || 0) })), ...remote]
    .sort((a, b) => (b.checkedAt || 0) - (a.checkedAt || 0));
}

// ---------------- history / caches ----------------
const memCache = new Map();
let SELLERS = { A3P5ROKL5A1OLE: 'Amazon', ...LS.get('ftc_sellers', {}) };
const PAGE = {}; // asin -> data read from the Amazon listing page by the extension
function getHistory() { return LS.get('ftc_history', []); }
function saveHistory(p) {
  memCache.set(p.asin, p);
  const h = getHistory().filter((x) => x.asin !== p.asin);
  h.unshift({ asin: p.asin, title: p.title, image: p.image, bsr: p.bsr, category: p.category, checkedAt: p.checkedAt, demo: !!p.demo, product: p });
  LS.set('ftc_history', h.slice(0, 40));
  clearTimeout(saveHistory._t);
  saveHistory._t = setTimeout(() => syncItem(p), 1500);
}
function cachedProduct(asin) {
  if (memCache.has(asin)) return memCache.get(asin);
  const h = getHistory().find((x) => x.asin === asin);
  return h?.product || null;
}
const costMem = () => LS.get('ftc_costs', {});

// ---------------- maths ----------------
const CAT_FACTOR = {
  grocery: 1, pet_products: .7, sports: .7, baby_product: .6, office_product: .6, video_games: .5, ce: .6,
  toy: 1, home_garden: 1, kitchen: 1, beauty: .9, drugstore: 1, diy: .9, book: 1.2, apparel: .6, shoes: .4,
  automotive: .5, musical_instruments: .3, lighting: .35, pc: .6, wireless: .6, jewelry: .25, watch: .25,
  luggage: .3, software: .2, dvd: .4, music: .4, large_appliances: .15, biss: .4, garden: .8, outdoors: .8,
};
// Approx. number of ranked products per UK category (calibrated against SellerAmp's BSR Top %)
const CAT_SIZE = { grocery: 2.1e6, pc: 5.27e6, beauty: 5.19e6, kitchen: 60e6 };
function topPct(bsr, group) {
  const n = CAT_SIZE[(group || '').replace('_display_on_website', '')];
  return bsr && n ? (bsr / n) * 100 : null;
}
function parseBought(str) {
  const m = String(str || '').match(/([\d.,]+)\s*(K)?\s*\+/i);
  if (!m) return null;
  const v = parseFloat(m[1].replace(/,/g, ''));
  return { n: m[2] ? v * 1000 : v, label: (m[2] ? m[1] + 'k' : m[1]) + '+/mo' };
}
function salesInfo(p) {
  const b = parseBought(p.bought || PAGE[p.asin]?.bought);
  if (b) return { n: b.n, label: b.label, src: 'amazon' };
  const k = p.keepa?.monthlySold;
  if (k > 0) return { n: k, label: (k >= 1000 ? +(k / 1000).toFixed(1) + 'k' : k) + '+/mo', src: 'keepa' };
  const e = estSales(p.bsr, p.categoryGroup);
  return { n: e, label: salesBucket(e), src: 'bsr' };
}
function estSales(bsr, group) {
  if (!bsr) return null;
  const key = (group || '').replace('_display_on_website', '');
  return 400000 * Math.pow(bsr, -0.75) * (CAT_FACTOR[key] ?? 0.6);
}
function salesBucket(n) {
  if (n == null) return '—';
  for (const x of [5000, 2000, 1000, 500, 200, 100, 50, 20, 10]) if (n >= x) return (x >= 1000 ? x / 1000 + 'k' : x) + '+/mo';
  return '<10/mo';
}
function sizeTier(d) {
  if (!d || !d.l || !d.w || !d.h) return null;
  const [a, b, c] = [d.l, d.w, d.h].sort((x, y) => y - x);
  const g = (d.kg || 0) * 1000;
  const fit = (A, B, C) => a <= A && b <= B && c <= C;
  if (fit(33, 23, 2.5) && g <= 100) return 'Light Envelope';
  if (fit(33, 23, 2.5) && g <= 460) return 'Standard Envelope';
  if (fit(33, 23, 4) && g <= 960) return 'Large Envelope';
  if (fit(33, 23, 6) && g <= 960) return 'Extra-large Envelope';
  if (fit(35, 25, 12) && g <= 3900) return 'Small Parcel';
  if (fit(45, 34, 26) && g <= 11900) return 'Standard Parcel';
  if (fit(61, 46, 46) && g <= 1760) return 'Small Oversize';
  if (fit(120, 60, 60) && g <= 29760) return 'Standard Oversize';
  return 'Large / Bulky Oversize';
}
function cuft(d) { return d && d.l && d.w && d.h ? (d.l * d.w * d.h) / 28316.85 : 0; }
function storagePerMonth() {
  const peak = new Date().getMonth() >= 9;
  return cuft(P?.dims) * (peak ? +S.storagePeak : +S.storageOff);
}

// ---------------- product state ----------------
let P = null;        // current product
let I = {};          // calculator inputs
let feeCache = new Map();
let offersPrimeOnly = false;
let offersShowAll = false;
const OFFERS_PAGE = 10;

function feeModel(price) {
  const k = price.toFixed(2);
  const hit = feeCache.get(k);
  if (hit) return { ...hit, exact: true };
  const pts = [...feeCache.values()];
  if (!pts.length) return null;
  const low = price <= 20;
  const same = pts.filter((x) => (x.price <= 20) === low);
  const pool = same.length ? same : pts;
  const near = pool.reduce((a, b) => (Math.abs(b.price - price) < Math.abs(a.price - price) ? b : a));
  const rate = near.price > 0 ? near.referral / near.price : 0.15;
  const otherRate = near.referral + near.fba > 0 ? near.other / (near.referral + near.fba) : 0;
  const referral = Math.round(price * rate * 100) / 100;
  return { price, referral, fba: near.fba, closing: near.closing, other: (referral + near.fba) * otherRate, tax: 0, exact: false };
}
function feesFor(price, mode) {
  const m = feeModel(price);
  if (!m) return null;
  const fba = mode === 'FBA' ? m.fba : 0;
  const other = mode === 'FBA' ? m.other : (m.referral + m.fba > 0 ? m.other * m.referral / (m.referral + m.fba) : 0);
  const base = m.referral + fba + m.closing + other;
  const dst = base * (+S.dst || 0) / 100;
  return { referral: m.referral, fba, closing: m.closing, other, dst, fees: base + dst, tax: m.tax, exact: m.exact };
}
function lowPriceFba(sale) {
  if (!(sale > 0 && sale <= 20)) return false;
  const a = feeModel(sale);
  const hi = [...feeCache.values()].filter((x) => x.price > 20).sort((x, y) => x.price - y.price)[0];
  return !!(a && hi && a.fba < hi.fba - 0.005);
}
function costInc() {
  const v = parseFloat(I.cost) || 0;
  return I.costVat === 'ex' ? v * 1.2 : v;
}
function calc(sale, mode = I.mode, costOverride) {
  if (!(sale > 0)) return null;
  const f = feesFor(sale, mode);
  if (!f) return null;
  const storage = mode === 'FBA' ? I.storage * storagePerMonth() : 0;
  const vat = S.vatOnFees ? (f.tax > 0 ? f.tax : 0.2 * (f.fees + storage)) : 0;
  const payout = sale - f.fees - vat - storage;
  const base = costOverride ?? costInc();
  const discount = base * I.discount / 100;
  const extras = mode === 'FBA' ? (+S.prep || 0) + (+S.inbound || 0) : (+S.fbmShip || 0);
  const netCost = base - discount + extras;
  const profit = payout - netCost;
  const roi = netCost > 0 ? (profit / netCost) * 100 : null;
  const margin = (profit / sale) * 100;
  const avail = payout - extras;
  const maxNet = Math.min(avail / (1 + S.minRoi / 100), avail - S.minProfit);
  // SellerAmp rounds Max Cost down and Breakeven up to the penny
  const maxCost = Math.floor((maxNet / (1 - I.discount / 100)) * 100 + 1e-6) / 100;
  return { sale, ...f, storage, vat, payout, discount, extras, netCost, profit, roi, margin, maxCost };
}
function breakeven() {
  if (!feeCache.size) return null;
  let lo = 0.01, hi = 5000;
  if ((calc(hi)?.profit ?? -1) < 0) return null;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (calc(mid).profit >= 0) hi = mid; else lo = mid;
  }
  return Math.ceil(hi * 100 - 1e-6) / 100;
}
function verdict(r) {
  if (!r || !(parseFloat(I.cost) > 0)) return 'grey';
  if (r.profit >= S.minProfit && (r.roi ?? 0) >= S.minRoi) return 'green';
  if (r.profit > 0) return 'amber';
  return 'red';
}

// ---------------- alerts ----------------
const MELT_RE = /\b(chocolate|choc|fudge|gumm(y|ies)|jelly bean|candy|caramel|toffee|wax melt|lip balm|lipstick|cocoa butter|shea butter|cheese|marshmallow)\b/i;
function buildAlerts(r) {
  const p = P, o = p.offers || { offers: [] };
  const A = [];
  // Eligibility
  const rs = p.restrictions || {};
  if (rs.status === 'eligible') A.push({ l: 'Eligibility', v: 'Eligible', c: 'g' });
  else if (rs.status === 'approval') A.push({ l: 'Eligibility', v: 'Approval required', c: 'a', link: rs.reasons?.[0]?.link, linkText: 'Apply' , note: rs.reasons?.[0]?.message });
  else if (rs.status === 'not_eligible' || rs.status === 'restricted') A.push({ l: 'Eligibility', v: 'Not eligible', c: 'r', note: rs.reasons?.[0]?.message });
  else A.push({ l: 'Eligibility', v: 'Unknown', c: 'x', note: rs.note });
  // FBA inbound (hazmat etc)
  const ib = p.inbound || {};
  if (ib.eligible === true) A.push({ l: 'Hazmat / FBA inbound', v: 'No issues', c: 'g' });
  else if (ib.eligible === false) A.push({ l: 'Hazmat / FBA inbound', v: 'Not FBA eligible', c: 'r', note: (ib.reasons || []).join(', ') });
  else A.push({ l: 'Hazmat / FBA inbound', v: 'Unknown', c: 'x', note: ib.note });
  // Dangerous goods
  const dg = (p.dgRegulation || []).filter(Boolean);
  if (!dg.length) A.push({ l: 'Dangerous goods', v: 'Not declared', c: 'x' });
  else if (dg.every((x) => x === 'not_applicable')) A.push({ l: 'Dangerous goods', v: 'No', c: 'g' });
  else A.push({ l: 'Dangerous goods', v: 'Declared: ' + dg.join(', '), c: 'a' });
  // Amazon on listing
  const amz = o.offers.find((x) => x.type === 'AMZ');
  if (amz) A.push({ l: 'Amazon on listing', v: amz.buyBox ? `Yes — ${money(amz.price)}, has Buy Box` : `Yes — ${money(amz.price)}`, c: amz.buyBox ? 'r' : 'a' });
  else A.push({ l: 'Amazon on listing', v: 'No', c: 'g' });
  // Buy Box share
  const bbHolder = o.offers.find((x) => x.buyBox);
  if (!o.offers.length) A.push({ l: 'Buy Box share', v: 'No offers', c: 'a' });
  else if (bbHolder?.type === 'AMZ') A.push({ l: 'Buy Box share', v: 'Unlikely while Amazon holds it', c: 'a' });
  else if (!bbHolder) A.push({ l: 'Buy Box share', v: 'Suppressed / none', c: 'a' });
  else A.push({ l: 'Buy Box share', v: 'Probably', c: 'g' });
  // Private label
  const sellers = o.offers.length;
  if (sellers <= 1 && !amz) A.push({ l: 'Private label', v: 'Possible (single seller)', c: 'a' });
  else A.push({ l: 'Private label', v: 'Unlikely', c: 'g' });
  // IP list
  const brands = (S.ipBrands || '').split(/[\n,]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const b = (p.brand || '').toLowerCase();
  if (b && brands.some((x) => b === x || b.includes(x))) A.push({ l: 'IP / brand', v: 'In your IP list', c: 'r' });
  else A.push({ l: 'IP / brand', v: 'Not in your IP list', c: 'g' });
  // Size tier
  const tier = sizeTier(p.dims);
  if (!tier) A.push({ l: 'Size tier', v: 'No dimensions', c: 'x' });
  else A.push({ l: 'Size tier', v: tier, c: /Oversize/.test(tier) ? 'a' : 'g' });
  // Meltable
  if (MELT_RE.test(p.title + ' ' + p.productType)) A.push({ l: 'Meltable', v: 'Possible', c: 'a', note: 'Amazon restricts meltables in warmer months' });
  else A.push({ l: 'Meltable', v: 'No', c: 'g' });
  // Low price FBA
  const sale = r?.sale ?? 0;
  A.push({ l: 'Low Price Fee', v: lowPriceFba(sale) ? 'Low Price FBA Fee in effect' : 'No', c: 'g' });
  // Variations
  if (p.variations) A.push({ l: 'Variations', v: p.variations.children ? `Yes (${p.variations.children} variations)` : 'Yes (child of parent)', c: 'a' });
  else A.push({ l: 'Variations', v: 'No', c: 'g' });
  // Batteries
  if (p.batteries && p.batteries !== 'false') A.push({ l: 'Batteries', v: 'Yes', c: 'a' });
  return A;
}

// ---------------- views ----------------
const view = () => $('#view');
let currentView = '';
function setNav(name) {
  $$('.bottombar [data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === name));
}
function loading(msg = 'Looking up…') { view().innerHTML = `<div class="loading"><div class="spinner"></div>${esc(msg)}</div>`; }
function errorBox(msg, extra = '') { return `<div class="error">${esc(msg)}</div>${extra}`; }

function panel(id, icon, title, body, headExtra = '') {
  const collapsed = LS.get('ftc_panels', {})[id];
  return `<section class="panel${collapsed ? ' collapsed' : ''}" data-panel="${id}">
    <div class="panel-head">${icon}<span class="title">${title}</span>${headExtra}${ICON.chev}</div>
    <div class="panel-body">${body}</div></section>`;
}
function bindPanels() {
  $$('.panel-head').forEach((h) => h.addEventListener('click', () => {
    const sec = h.parentElement; sec.classList.toggle('collapsed');
    const st = LS.get('ftc_panels', {}); st[sec.dataset.panel] = sec.classList.contains('collapsed'); LS.set('ftc_panels', st);
  }));
}

// ---- home ----
function viewHome() {
  currentView = 'home';
  const h = mergedHistory().slice(0, 6);
  view().innerHTML = `
    <div class="hero">
      ${LOGO}
      <p>Search an ASIN, barcode, Amazon link or keywords.</p>
      ${!S.key ? `<div class="error" style="text-align:left">Set your password in <a href="#/settings">Settings</a> first.</div>` : ''}
      <div class="btns">
        ${EMBED ? '' : `<a class="btn primary" href="#/scan">${ICON.scan} Scan barcode</a>`}
        <a class="btn" href="#/q/demo">Try demo</a>
      </div>
    </div>
    ${h.length ? panel('recent', ICON.list, 'Recent', h.map(listItemHistory).join('')) : ''}`;
  bindPanels();
}
function listItemHistory(x) {
  return `<a class="list-item" href="#/p/${x.asin}">
    ${x.image ? `<img src="${esc(x.image)}" alt="">` : '<div class="ph"></div>'}
    <div style="min-width:0"><div class="t">${esc(x.title)}</div><div class="m">${x.asin}${x.bsr ? ' · BSR ' + short(x.bsr) : ''}${x.demo ? ' · demo' : ''}</div></div>
    <div class="x">${ago(x.checkedAt)}${x.profit != null ? `<br><span class="${x.profit < 0 ? 'neg' : 'pos'}">${money(x.profit)}${x.roi != null ? ' · ' + Math.round(x.roi) + '%' : ''}</span>` : ''}</div></a>`;
}

// ---- history ----
function viewHistory() {
  currentView = 'history';
  const h = mergedHistory();
  view().innerHTML = panel('history', ICON.list, 'History', h.length ? h.map(listItemHistory).join('') : '<div class="empty">No lookups yet</div>')
    + (h.length ? '<button class="btn block" id="clear-hist">Clear history</button>' : '');
  bindPanels();
  $('#clear-hist')?.addEventListener('click', () => {
    if (!confirm('Clear history on all your devices?')) return;
    LS.set('ftc_history', []); memCache.clear(); SYNC.items = [];
    if (SYNC.configured) apiPost('/api/history', { clear: true }).catch(() => {});
    viewHistory();
  });
}

// ---- search ----
async function viewSearch(q) {
  currentView = 'search';
  if (!S.key && q.toLowerCase() !== 'demo') { location.hash = '#/settings'; toast('Enter your password first'); return; }
  $('#search-input').value = q === 'demo' ? '' : q;
  loading();
  try {
    const j = await api('/api/lookup?q=' + encodeURIComponent(q));
    if (j.type === 'product') {
      saveHistory(j.product);
      history.replaceState(null, '', '#/p/' + j.product.asin);
      showProduct(j.product);
    } else {
      view().innerHTML = panel('results', ICON.list, `Results for “${esc(j.query)}”`, j.items.map((x) => `
        <a class="list-item" href="#/p/${x.asin}/refresh">
          ${x.image ? `<img src="${esc(x.image)}" alt="">` : '<div class="ph"></div>'}
          <div style="min-width:0"><div class="t">${esc(x.title)}</div><div class="m">${x.asin} · ${esc(x.brand || '')}</div></div>
          <div class="x">${x.bsr ? 'BSR ' + short(x.bsr) + '<br><span class="m">' + esc(x.category || '') + '</span>' : ''}</div></a>`).join(''));
      bindPanels();
    }
  } catch (e) {
    view().innerHTML = errorBox(e.message, e.status === 401 ? '<a class="btn" href="#/settings">Open settings</a>' : '');
  }
}

// ---- product ----
async function viewProduct(asin, refresh) {
  currentView = 'product';
  const cached = !refresh && cachedProduct(asin);
  if (cached && (cached.demo || Date.now() - cached.checkedAt < 3600e3)) return showProduct(cached);
  if (asin === 'B0F1YWGZYQ' && cachedProduct(asin)?.demo) return viewSearch('demo');
  return viewSearch(asin);
}

function showProduct(p) {
  currentView = 'product';
  P = p;
  offersShowAll = false;
  if (PAGE[p.asin]?.bought) p.bought = PAGE[p.asin].bought;
  if (PAGE[p.asin]?.stock) p.stock = PAGE[p.asin].stock;
  // fresh lookups drop old stock; the extension (or server fallback) refills it
  loadAod(p);
  loadKeepa(p);
  feeCache = new Map((p.fees || []).map((f) => [Number(f.price).toFixed(2), f]));
  const mem = costMem()[p.asin] || {};
  const o = p.offers || { offers: [] };
  I = {
    cost: mem.cost ?? '',
    costVat: mem.costVat ?? S.costVat,
    sale: o.buyBoxPrice || o.offers[0]?.price || '',
    mode: S.defaultMode,
    storage: 0,
    discount: 0,
    qty: 1,
  };
  renderProduct();
}

function renderProduct() {
  const p = P;
  const o = p.offers || { offers: [], counts: {} };
  const img = p.image ? `<img src="${esc(p.image)}" alt="">` : '<div class="noimg">No image</div>';
  const links = [
    ['https://www.amazon.co.uk/dp/' + p.asin, '<img src="/icons/amazon.png" alt="">', 'Amazon', ''],
    ['https://keepa.com/#!product/2-' + p.asin, '<img src="/icons/keepa.png" alt="">', 'Keepa', 'tile'],
    ['https://www.google.co.uk/search?q=' + encodeURIComponent(p.ean || p.title), '<img src="/icons/google.png" alt="">', 'Google', ''],
    ['https://sellercentral.amazon.co.uk/product-search/search?q=' + p.asin, ICON.box, 'Seller Central', ''],
  ].map(([h, i, t, c]) => `<a href="${h}" target="_blank" rel="noopener" title="${t}" class="${c}">${i}</a>`).join('');

  const errs = Object.entries(p.errors || {}).filter(([k, v]) => v && k !== 'inbound');
  const details = `
    <div class="pd">
      <div class="pd-img">${img}</div>
      <div style="min-width:0">
        <div class="pd-title">${esc(p.title)}</div>
        <div class="pd-sub">by ${esc(p.brand || '—')} | ${esc(p.category || '—')}</div>
        <div class="pd-id" data-copy="${p.asin}">${ICON.copy} ASIN: ${p.asin}</div>
        ${p.ean ? `<div class="pd-id" data-copy="${esc(p.ean)}">${ICON.copy} EAN: ${esc(p.ean)}</div>` : ''}
        <div class="pd-links">${links}</div>
        ${p.demo ? '<span class="demo-flag">DEMO DATA</span>' : ''}
      </div>
    </div>
    ${errs.length ? `<div class="error" style="margin-top:10px;font-size:13px">${errs.map(([k, v]) => `<b>${k}:</b> ${esc(v)}`).join('<br>')}</div>` : ''}`;

  const quick = `
    <div class="tiles c2">
      <div class="tile" id="t-elig"><div class="tile-h">Eligible</div><div class="tile-v"></div></div>
      <div class="tile t-green" id="t-alerts"><div class="tile-h">Alerts</div><div class="tile-v"></div></div>
    </div>
    <div class="tiles c3">
      <div class="tile" id="t-bsr"><div class="tile-h">BSR</div><div class="tile-v"></div></div>
      <div class="tile t-blue" id="t-sales"><div class="tile-h">Est. Sales</div><div class="tile-v"></div></div>
      <div class="tile" id="t-max"><div class="tile-h">Max Cost</div><div class="tile-v"></div></div>
    </div>
    <div class="tiles c2">
      <div class="tile"><div class="tile-h">Cost Price</div><div class="tile-in">${moneyInput('q-cost', true)}</div></div>
      <div class="tile"><div class="tile-h">Sale Price</div><div class="tile-in">${moneyInput('q-sale', false)}</div></div>
    </div>
    <div class="tiles c3">
      <div class="tile" id="t-profit"><div class="tile-h">Profit</div><div class="tile-v"></div></div>
      <div class="tile" id="t-roi"><div class="tile-h">ROI</div><div class="tile-v"></div></div>
      <div class="tile" id="t-be"><div class="tile-h">Breakeven</div><div class="tile-v"></div></div>
    </div>`;

  const eligUnknown = (p.restrictions?.status || 'unknown') === 'unknown';
  const alerts = `${eligUnknown ? `<div class="notice">Eligibility couldn't be checked${p.restrictions?.note ? ' — ' + esc(p.restrictions.note) : ''}.</div>` : ''}
    <table class="kv"><tbody id="alerts-body"></tbody></table>`;

  const offers = `
    <div class="offers-top">
      <span>Live (${o.offers.length})</span><span class="grow"></span>
      <span>All</span>
      <label class="switch"><input type="checkbox" id="prime-only" ${offersPrimeOnly ? 'checked' : ''}><span></span></label>
      <span>Prime (${o.offers.filter((x) => x.prime).length})</span>
    </div>
    <table class="otable">
      <thead><tr><th></th><th>Seller</th><th title="Max units you can order from this seller (Amazon caps at 30)">Stock</th><th>Price</th><th>Profit</th><th>ROI</th></tr></thead>
      <tbody id="offers-body"></tbody>
    </table>
    <div class="offers-foot">
      <span class="total">Total: ${o.total ?? o.offers.length}</span>
      ${o.counts?.AMZ ? '<span class="badge AMZ">AMZ</span>' : ''}
      <span class="badge FBA">FBA: ${o.counts?.FBA ?? 0}</span>
      ${o.counts?.FBM ? `<span class="badge FBM">FBM: ${o.counts.FBM}</span>` : ''}
      <span style="flex:1"></span>
      <button class="btn" id="stock-keepa" title="Uses several Keepa tokens">Load stock</button>
      <button class="btn" id="offers-more">Load more</button>
    </div>`;

  const ranks = `<div class="rows" id="ranks-rows"></div>
    <div class="checked"><span>Last Checked ${ago(p.checkedAt)}</span>
      <a class="btn" href="#/p/${p.asin}/refresh" id="btn-refresh">${ICON.refresh} Refresh</a></div>`;

  const discOpts = [0, 5, 10, 15, 20, 25, 30].map((d) => `<option value="${d}">${d ? d + '% off cost' : 'No discount'}</option>`).join('');
  const calcPanel = `
    <div class="box rows calc-in">
      <div class="row"><span class="l">Cost Price</span>${moneyInput('c-cost', true)}</div>
      <div class="row"><span class="l">Sale Price</span>${moneyInput('c-sale', false)}</div>
      <div class="row"><span class="l">Fulfilment Type</span>
        <div class="seg" id="c-mode"><button data-m="FBA">FBA</button><button data-m="FBM">FBM</button></div></div>
      <div class="row"><span class="l">Storage (Mos)</span>
        <div class="slider"><input type="range" min="0" max="12" step="1" id="c-storage" value="0"><b id="c-storage-v">0</b></div></div>
      <div class="row"><span class="l">Discount</span><select class="sel" id="c-discount">${discOpts}</select></div>
    </div>
    <div class="box rows res" id="res"></div>
    <div class="box rows">
      <div class="row"><span class="l" style="text-decoration:underline dotted var(--ink-3)">Quantity</span><input class="qty" id="c-qty" type="number" inputmode="numeric" min="1" value="1"></div>
      <div class="row" id="qty-total" style="font-size:14px;color:var(--ink-2)"></div>
    </div>
    <button class="btn block" id="btn-copy2">${ICON.copy} Copy row for Google Sheets</button>`;

  view().innerHTML =
    panel('details', ICON.box, 'Product Details', details) +
    panel('quick', ICON.bolt, 'Quick Info', quick) +
    panel('alerts', ICON.bell, 'Alerts', alerts, '<span id="alert-pills"></span>') +
    panel('offers', ICON.cart, 'Offers', offers) +
    panel('ranks', ICON.chart, 'Ranks &amp; Estimates', ranks) +
    panel('calc', ICON.calc, 'Profit Calculator', calcPanel);

  bindPanels();
  applyQuickMode();
  bindProduct();
  syncInputs();
  update();
}

function moneyInput(id, withVat) {
  return `<div class="money"><span class="cur">£</span>
    <input id="${id}" type="text" inputmode="${S.autoDecimal !== false ? 'numeric' : 'decimal'}" autocomplete="off">
    ${withVat ? `<select id="${id}-vat"><option value="inc">inc. VAT</option><option value="ex">ex. VAT</option></select>` : '<span class="tail"></span>'}</div>`;
}

function syncInputs(except) {
  for (const id of ['q-cost', 'c-cost']) if (id !== except) $('#' + id).value = I.cost === '' ? '' : I.cost;
  for (const id of ['q-sale', 'c-sale']) if (id !== except) $('#' + id).value = I.sale === '' ? '' : (typeof I.sale === 'number' ? I.sale.toFixed(2) : I.sale);
  for (const id of ['q-cost-vat', 'c-cost-vat']) $('#' + id).value = I.costVat;
  $$('#c-mode button').forEach((b) => b.classList.toggle('on', b.dataset.m === I.mode));
  $('#c-storage').value = I.storage; $('#c-storage-v').textContent = I.storage;
  $('#c-discount').value = I.discount;
}

let feeTimer;
function scheduleExactFees() {
  clearTimeout(feeTimer);
  const sale = parseFloat(I.sale);
  if (!(sale > 0) || P.demo || feeCache.has(sale.toFixed(2))) return;
  feeTimer = setTimeout(async () => {
    try {
      const j = await api(`/api/fees?asin=${P.asin}&prices=${sale.toFixed(2)}`);
      for (const f of j.fees || []) feeCache.set(Number(f.price).toFixed(2), f);
      update();
    } catch {}
  }, 700);
}

function bindProduct() {
  $$('[data-copy]').forEach((el) => el.addEventListener('click', () => copy(el.dataset.copy)));
  for (const id of ['q-cost', 'c-cost']) moneyField($('#' + id), (v) => { I.cost = v; syncInputs(id); rememberCost(); update(); });
  for (const id of ['q-sale', 'c-sale']) moneyField($('#' + id), (v) => { I.sale = v; syncInputs(id); update(); scheduleExactFees(); });
  for (const id of ['q-cost-vat', 'c-cost-vat']) $('#' + id).addEventListener('change', (e) => { I.costVat = e.target.value; syncInputs(); rememberCost(); update(); });
  $$('#c-mode button').forEach((b) => b.addEventListener('click', () => { I.mode = b.dataset.m; syncInputs(); update(); }));
  $('#c-storage').addEventListener('input', (e) => { I.storage = +e.target.value; $('#c-storage-v').textContent = I.storage; update(); });
  $('#c-discount').addEventListener('change', (e) => { I.discount = +e.target.value; update(); });
  $('#c-qty').addEventListener('input', (e) => { I.qty = Math.max(1, parseInt(e.target.value) || 1); update(); });
  $('#prime-only').addEventListener('change', (e) => { offersPrimeOnly = e.target.checked; update(); });
  $('#offers-more').addEventListener('click', () => { offersShowAll = true; update(); });
  $('#stock-keepa').addEventListener('click', () => loadKeepaStock(P));
  $('#btn-copy2').addEventListener('click', copyRow);
  $('#offers-body').addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    const tr = e.target.closest('tr[data-price]'); if (!tr) return;
    I.sale = parseFloat(tr.dataset.price); syncInputs(); update(); scheduleExactFees(); toast('Sale price set to ' + money(I.sale));
  });
  $('#res').addEventListener('click', (e) => {
    if (e.target.closest('[data-toggle=fees]')) $('#fee-break')?.classList.toggle('open');
  });
}
// Cash-register style entry (like SellerAmp): 1-2 digits are whole pounds (4 -> 4, 40 -> 40);
// from the 3rd digit the last two become pence (405 -> 4.05, 1333 -> 13.33). Typing "." switches to normal entry.
function moneyField(el, onVal) {
  // select the whole value when the box is entered, so new digits replace the old price
  let fresh = false, manual = false;
  el.addEventListener('focus', () => { fresh = true; manual = false; try { el.setSelectionRange(0, el.value.length); } catch {} });
  el.addEventListener('mouseup', (e) => { if (fresh) { e.preventDefault(); fresh = false; } });
  el.addEventListener('touchend', () => { if (fresh) { setTimeout(() => { try { el.setSelectionRange(0, el.value.length); } catch {} }, 0); fresh = false; } });
  el.addEventListener('beforeinput', (e) => { if (e.data && /[.,]/.test(e.data)) manual = true; });
  el.addEventListener('input', () => {
    let v = el.value;
    if (S.autoDecimal !== false && !manual) {
      const d = v.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9);
      v = !d ? '' : d.length <= 2 ? d : (parseInt(d, 10) / 100).toFixed(2);
      el.value = v;
      try { el.setSelectionRange(v.length, v.length); } catch {}
    } else {
      v = v.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
      if (v !== el.value) el.value = v;
    }
    onVal(v);
  });
}
function stockFor(o) {
  const list = (P?.stock || []).filter((x) => x.id === o.sellerId && x.max != null);
  if (!list.length) return null;
  const best = list.reduce((a, b) => (Math.abs((b.price ?? 0) - o.price) < Math.abs((a.price ?? 0) - o.price) ? b : a));
  return best.max;
}
let aodTimer = null;
async function loadAod(p) {
  if (p.demo || p._aodBusy) return;
  if (p.stock && p.stockAt && Date.now() - p.stockAt < 10 * 60e3) return;
  p._aodBusy = true;
  try {
    const j = await api('/api/aod?asin=' + p.asin);
    if (j.sellers) { Object.assign(SELLERS, j.sellers); LS.set('ftc_sellers', SELLERS); }
    if (j.stock && j.stock.length) { p.stock = j.stock; p.stockAt = Date.now(); p.stockSrc = 'aod'; saveHistory(p); }
    if (P === p && currentView === 'product') update();
  } catch {}
  p._aodBusy = false;
}
async function loadKeepaStock(p) {
  if (!p || p.demo || p._kStockBusy) return;
  p._kStockBusy = true; update();
  try {
    const j = await api('/api/keepa?stock=1&asin=' + p.asin);
    if (j.configured === false) toast('Add KEEPA_API_KEY in Vercel first');
    else if (j.error === 'tokens') toast('Out of Keepa tokens' + (j.refillIn ? ` — next in ${Math.ceil(j.refillIn / 1000)}s` : ''));
    else if (j.error) toast('Keepa: ' + j.error);
    else if (j.stock) {
      if (!j.stock.some((x) => x.max != null)) toast('Keepa has no stock data for this one');
      else {
        // keep any drawer stock Keepa didn't cover; Keepa fills the rest
        p.stock = j.stock; p.stockAt = j.at; p.stockSrc = 'keepa';
        if (j.monthlySold) p.keepa = { monthlySold: j.monthlySold, at: j.at };
        saveHistory(p);
        if (j.tokensLeft != null && !j.cached) toast(`Stock from Keepa · ${j.tokensLeft} tokens left`);
      }
    }
  } catch (e) { toast('Keepa stock failed'); }
  p._kStockBusy = false;
  if (P === p && currentView === 'product') update();
}
async function loadKeepa(p) {
  if (p.demo || p._keepaBusy || SYNC.keepa === false) return;
  if (p.keepa && Date.now() - p.keepa.at < 12 * 3600e3) return;
  p._keepaBusy = true;
  try {
    const j = await api('/api/keepa?asin=' + p.asin);
    if (j.configured === false) SYNC.keepa = false;
    else if (j.at) { p.keepa = { monthlySold: j.monthlySold, at: j.at }; saveHistory(p); }
    if (P === p && currentView === 'product') update();
  } catch {}
  p._keepaBusy = false;
}
function rememberCost() {
  const m = costMem(); m[P.asin] = { cost: I.cost, costVat: I.costVat, at: Date.now() }; LS.set('ftc_costs', m);
  clearTimeout(rememberCost._t);
  const asin = P.asin, cost = I.cost, costVat = I.costVat;
  const prod = P;
  if (!P.demo && SYNC.configured !== false) rememberCost._t = setTimeout(() => { apiPost('/api/history', { cost: { asin, cost, costVat } }).catch(() => {}); if (P === prod) syncItem(prod); }, 900);
}

function setTile(id, value, cls) {
  const t = $('#' + id); if (!t) return;
  t.className = 'tile' + (cls ? ' t-' + cls : '');
  $('.tile-v', t).innerHTML = value;
}

function update() {
  if (!P) return;
  const p = P, o = p.offers || { offers: [] };
  const sale = parseFloat(I.sale);
  const r = calc(sale);
  const v = verdict(r);
  const hasCost = parseFloat(I.cost) > 0;

  // eligibility tile
  const st = p.restrictions?.status;
  setTile('t-elig', st === 'eligible' ? 'Yes' : st === 'approval' ? 'Approval needed' : st === 'not_eligible' || st === 'restricted' ? 'No' : 'Check Alerts Panel',
    st === 'eligible' ? 'green' : st === 'approval' ? 'amber' : st === 'not_eligible' || st === 'restricted' ? 'red' : 'amber');

  // alerts
  const A = buildAlerts(r);
  const n = { g: 0, a: 0, r: 0 };
  A.forEach((x) => { if (n[x.c] != null) n[x.c]++; });
  const pills = `<span class="pill g${n.g ? '' : ' dim'}">${n.g}</span> <span class="pill a${n.a ? '' : ' dim'}">${n.a}</span> <span class="pill r${n.r ? '' : ' dim'}">${n.r}</span>`;
  $('#alert-pills').innerHTML = pills;
  setTile('t-alerts', pills, n.r ? 'red' : n.a ? 'amber' : 'green');
  $('#alerts-body').innerHTML = A.map((x) => `<tr><td><span class="dot ${x.c}"></span>${esc(x.l)}</td>
    <td class="v-${x.c}">${esc(x.v)}${x.link ? ` · <a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.linkText || 'Open')}</a>` : ''}${x.note ? `<span class="small">${esc(x.note)}</span>` : ''}</td></tr>`).join('');

  // BSR / sales
  const si = salesInfo(p);
  const est = si.n;
  const tp = topPct(p.bsr, p.categoryGroup);
  setTile('t-bsr', p.bsr ? short(p.bsr) + (tp != null ? ` <span class="sub">(${tp < 1 ? tp.toFixed(2) : tp.toFixed(1)}%)</span>` : '') : '—', !p.bsr ? 'grey' : est >= 100 ? 'green' : est >= 20 ? 'amber' : 'red');
  setTile('t-sales', si.label, 'blue');

  // money tiles
  setTile('t-max', r ? money(r.maxCost) : '—', !r ? 'grey' : !hasCost ? 'blue' : costInc() <= r.maxCost ? 'green' : 'red');
  const tileCls = { green: 'green', amber: 'amber', red: 'red', grey: 'grey' }[v];
  setTile('t-profit', r && hasCost ? money(r.profit) : '—', tileCls);
  setTile('t-roi', r && hasCost ? pct(r.roi) : '—', tileCls);
  const be = hasCost ? breakeven() : null;
  setTile('t-be', be ? money(be) : '—', !be ? 'grey' : sale >= be ? 'green' : 'red');

  // offers table
  const allRows = o.offers.filter((x) => !offersPrimeOnly || x.prime);
  const rows = offersShowAll ? allRows : allRows.slice(0, OFFERS_PAGE);
  const moreBtn = $('#offers-more');
  const ksBtn = $('#stock-keepa');
  if (ksBtn) {
    const have = (P.stock || []).some((x) => x.max != null);
    ksBtn.hidden = P.demo || (have && P.stockSrc !== 'keepa');
    ksBtn.disabled = !!P._kStockBusy;
    ksBtn.textContent = P._kStockBusy ? 'Loading stock…' : P.stockSrc === 'keepa' ? 'Keepa stock ' + ago(P.stockAt) : 'Load stock';
  }
  if (moreBtn) { moreBtn.disabled = rows.length >= allRows.length; moreBtn.textContent = moreBtn.disabled ? 'All loaded' : `Load more (${allRows.length - rows.length})`; }
  // Buy Box: SP-API flag, else the offer Amazon pins at the top of its offers drawer
  const anyBB = o.offers.some((x) => x.buyBox);
  const pin = (P.stock || []).find((s) => s.pinned);
  const isBB = (x) => x.buyBox || (!anyBB && pin && pin.id === x.sellerId && (pin.price == null || Math.abs(pin.price - x.price) < 0.01));
  $('#offers-body').innerHTML = rows.length ? rows.map((x, i) => {
    const rr = calc(x.price);
    const ok = rr && hasCost;
    const c = !ok ? '' : rr.profit >= S.minProfit && rr.roi >= S.minRoi ? 'pos' : rr.profit < 0 ? 'neg' : '';
    const bb = isBB(x);
    const mine = x.mine || (P.me && x.sellerId === P.me);
    const name = SELLERS[x.sellerId] || 'Seller ' + x.sellerId;
    const badge = mine
      ? `<a class="badge me" data-tip="You — ${esc(name)} (${x.type})" href="https://www.amazon.co.uk/sp?seller=${x.sellerId}" target="_blank" rel="noopener">${LOGO}</a>`
      : `<a class="badge ${x.type}" data-tip="${esc(name)}" href="https://www.amazon.co.uk/sp?seller=${x.sellerId}" target="_blank" rel="noopener">${x.type}</a>`;
    return `<tr data-price="${x.price}" class="${bb ? 'bb' : ''}${mine ? ' mine' : ''}"><td>${i + 1}</td>
      <td>${badge}${bb ? '<span class="bbstar" title="Buy Box">★</span>' : ''}</td>
      <td class="stock">${(() => { const n = stockFor(x); return n == null ? '—' : P.stockSrc === 'keepa' && n >= 10 ? '10+' : n >= 30 ? '30+' : n; })()}</td>
      <td>${money(x.price).replace('£ ', '£')}</td>
      <td class="${c}">${ok ? money(rr.profit).replace('£ ', '£') : '—'}</td>
      <td class="${c}">${ok ? Math.round(rr.roi) + '%' : '—'}</td></tr>`;
  }).join('') : `<tr><td colspan="6" class="empty">${p.errors?.offers ? 'Offers unavailable' : 'No live offers'}</td></tr>`;

  // ranks & estimates
  const comp = o.offers.filter((x) => (x.type !== 'FBM') && o.buyBoxPrice && x.price <= o.buyBoxPrice * 1.05).length;
  const amzBB = o.offers.some((x) => x.type === 'AMZ' && x.buyBox);
  const share = est != null ? (1 / (comp + 1)) * (amzBB ? 0.5 : 1) : null;
  const yours = est != null ? est * share : null;
  const days = yours ? I.qty / (yours / 30) : null;
  const d = p.dims;
  $('#ranks-rows').innerHTML = [
    ['BSR (Top %)', p.bsr ? `#${num(p.bsr)}${tp != null ? ` (${tp.toFixed(2)}%)` : ''} in ${esc(p.category || '—')}` : '—'],
    ['Buy Box', o.buyBoxPrice ? money(o.buyBoxPrice) + (amzBB ? ' <span class="badge AMZ" style="font-size:11px">Amazon</span>' : '') : '—'],
    ['Lowest FBA (Sellers)', (() => { const f = o.offers.filter((x) => x.type === 'FBA'); return f.length ? `${money(f[0].price)} (${f.length})` : '—'; })()],
    ['Lowest FBM', (() => { const f = o.offers.filter((x) => x.type === 'FBM'); return f.length ? `${money(f[0].price)} (${f.length})` : '—'; })()],
    p.subCategory ? ['Sub-category', `#${num(p.subCategory.rank)} in ${esc(p.subCategory.title)}`] : null,
    ['Estimated Sales', si.src === 'amazon' ? `${si.label} <span style="color:var(--ink-3);font-size:12px">Amazon “bought in past month”</span>` : si.src === 'keepa' ? `${si.label} <span style="color:var(--ink-3);font-size:12px">Keepa (bought in past month)</span>` : est != null ? `~${num(Math.round(est))}/mo <span style="color:var(--ink-3);font-size:12px">from BSR</span>` : 'Not enough data'],
    ['Est. Sales (you)', yours != null ? `~${num(Math.round(yours))}/mo` : 'Not enough data'],
    ['Est. Time to Sale', days != null ? (days < 1 ? '< 1 day' : `~${Math.round(days)} day${Math.round(days) === 1 ? '' : 's'}`) + ` (qty ${I.qty})` : 'Not enough data'],
    ['Package', d?.l ? `${d.l.toFixed(1)} × ${d.w.toFixed(1)} × ${d.h.toFixed(1)} cm${d.kg ? ' · ' + d.kg.toFixed(2) + ' kg' : ''}` : '—'],
    ['Storage / month', d?.l ? money(storagePerMonth()) : '—'],
  ].filter(Boolean).map(([l, v]) => `<div class="row"><span class="l">${l}</span><span class="r">${v}</span></div>`).join('');

  // results
  if (!r) {
    $('#res').innerHTML = `<div class="empty">${feeCache.size ? 'Enter a sale price' : 'Fee data unavailable' + (p.errors?.fees ? ' — ' + esc(p.errors.fees) : '')}</div>`;
  } else {
    const pc = (x) => (x < 0 ? 'neg' : '');
    $('#res').innerHTML = `
      <div class="row big"><span class="l">Profit</span><span class="r ${hasCost ? pc(r.profit) : ''}">${hasCost ? money(r.profit) : '—'}</span></div>
      <div class="row big"><span class="l">ROI</span><span class="r ${hasCost ? pc(r.profit) : ''}">${hasCost ? pct(r.roi) : '—'}</span></div>
      <div class="row big"><span class="l">Maximum Cost</span><span class="r">${money(r.maxCost)} <span style="font-weight:400;color:var(--blue);font-size:15px">(inc.)</span></span></div>
      <div class="row" data-toggle="fees" style="cursor:pointer"><span class="l">Total Fees ▾</span><span class="r">${money(r.fees + r.storage)}${r.exact ? '' : ' <span style="font-size:11px;color:var(--ink-3)">est.</span>'}</span></div>
      <div class="fee-break" id="fee-break">
        <div><span>Referral fee</span><span>${money(r.referral)}</span></div>
        ${I.mode === 'FBA' ? `<div><span>FBA fulfilment</span><span>${money(r.fba)}</span></div>` : ''}
        ${r.closing ? `<div><span>Closing fee</span><span>${money(r.closing)}</span></div>` : ''}
        ${r.other ? `<div><span>Other</span><span>${money(r.other)}</span></div>` : ''}
        ${r.dst ? `<div><span>Digital Services Fee</span><span>${money(r.dst)}</span></div>` : ''}
        ${r.storage ? `<div><span>Storage (${I.storage} mo)</span><span>${money(r.storage)}</span></div>` : ''}
      </div>
      <div class="row"><span class="l">VAT on Fees</span><span class="r">${money(r.vat)}</span></div>
      <div class="row"><span class="l">Discount</span><span class="r">${money(r.discount)}</span></div>
      ${r.extras ? `<div class="row"><span class="l">${I.mode === 'FBA' ? 'Prep &amp; inbound' : 'FBM shipping'}</span><span class="r">${money(r.extras)}</span></div>` : ''}
      <div class="row"><span class="l">Profit Margin</span><span class="r">${hasCost ? pct(r.margin) : '—'}</span></div>
      <div class="row"><span class="l">Breakeven Sale Price</span><span class="r">${be ? money(be) : '—'}</span></div>
      <div class="row"><span class="l">Estimated Amz. Payout</span><span class="r">${money(r.payout)}</span></div>`;
  }
  $('#qty-total').innerHTML = r && hasCost
    ? `<span>Total cost ${money(r.netCost * I.qty)}</span><span>Total profit <b class="${r.profit < 0 ? 'neg' : 'pos'}">${money(r.profit * I.qty)}</b></span>`
    : '';
}

function copyRow() {
  if (!P) return toast('Open a product first');
  const r = calc(parseFloat(I.sale));
  const est = estSales(P.bsr, P.categoryGroup);
  const row = [
    new Date().toLocaleDateString('en-GB'), P.asin, P.title, P.ean || '',
    costInc().toFixed(2), r ? r.sale.toFixed(2) : '', r ? r.profit.toFixed(2) : '', r?.roi != null ? r.roi.toFixed(1) + '%' : '',
    r ? r.maxCost.toFixed(2) : '', P.bsr || '', est != null ? Math.round(est) : '', I.qty,
  ].join('\t');
  copy(row);
}

// ---- settings ----
function viewSettings() {
  currentView = 'settings';
  const f = (key, label, hint, type = 'number', step = '0.01') => `
    <div class="f"><label for="s-${key}">${label}${hint ? `<small>${hint}</small>` : ''}</label>
    <input id="s-${key}" data-key="${key}" type="${type}" step="${step}" inputmode="decimal" value="${esc(S[key])}"></div>`;
  view().innerHTML =
    panel('s-conn', ICON.box, 'Connection', `<div class="form">
      ${f('key', 'Password', 'The APP_PASSWORD you set in Vercel', 'password')}
      <div class="f"><button class="btn" id="s-test">Test connection</button><span class="status" id="s-status"></span></div></div>`) +
    panel('s-calc', ICON.calc, 'Profit settings', `<div class="form">
      ${f('minRoi', 'Minimum ROI %', 'Used for Max Cost and green/red colours', 'number', '1')}
      ${f('minProfit', 'Minimum profit £', '')}
      <div class="f"><label for="s-vatOnFees">Add 20% VAT on fees<small>Keep on while you're not VAT registered</small></label>
        <label class="switch"><input type="checkbox" id="s-vatOnFees" ${S.vatOnFees ? 'checked' : ''}><span></span></label></div>
      <div class="f"><label for="s-autoDecimal">Auto decimal point<small>Like SellerAmp: 40 stays 40, 405 becomes 4.05, 1333 becomes 13.33</small></label>
        <label class="switch"><input type="checkbox" id="s-autoDecimal" ${S.autoDecimal !== false ? 'checked' : ''}><span></span></label></div>
      ${f('dst', 'Digital Services Fee %', 'Amazon UK charges 2% on selling + FBA fees')}
      ${f('prep', 'Prep fee per unit £', 'e.g. your prep centre charge')}
      ${f('inbound', 'Inbound shipping per unit £', 'Shipping to Amazon')}
      ${f('fbmShip', 'FBM shipping per unit £', 'Only used in FBM mode')}
      <div class="f"><label for="s-costVat">Cost prices entered as</label>
        <select class="sel" id="s-costVat" style="width:44%"><option value="inc">inc. VAT</option><option value="ex">ex. VAT</option></select></div>
      <div class="f"><label for="s-defaultMode">Default fulfilment</label>
        <select class="sel" id="s-defaultMode" style="width:44%"><option>FBA</option><option>FBM</option></select></div>
      ${f('storageOff', 'Storage £/cu ft — Jan–Sep', 'Check your Seller Central rate card')}
      ${f('storagePeak', 'Storage £/cu ft — Oct–Dec', '')}
    </div>`) +
    panel('s-panel', ICON.box, 'Chrome panel', `<div class="form">
      <div class="f"><label for="s-panelSide">Panel side<small>Which side of Amazon listings the panel sits on</small></label>
        <select class="sel" id="s-panelSide" style="width:44%"><option value="left">Left</option><option value="right">Right</option></select></div>
      ${f('panelWidth', 'Panel width (px)', '300–700', 'number', '10')}
    </div>`) +
    panel('s-ip', ICON.bell, 'IP brand list', `<div class="form"><div class="f stack">
      <label for="s-ipBrands">Brands to flag red in Alerts<small>One per line or comma-separated. Add brands you've seen IP complaints for.</small></label>
      <textarea id="s-ipBrands">${esc(S.ipBrands)}</textarea></div></div>`);
  bindPanels();
  $('#s-costVat').value = S.costVat;
  $('#s-panelSide').value = S.panelSide;
  $('#s-panelSide').addEventListener('change', (e) => { S.panelSide = e.target.value; saveSettings(); sendLayout(); toast('Saved'); });
  $('#s-panelWidth').addEventListener('change', () => setTimeout(sendLayout, 0));
  $('#s-defaultMode').value = S.defaultMode;
  $$('#view [data-key]').forEach((el) => el.addEventListener('change', () => {
    S[el.dataset.key] = el.type === 'number' ? parseFloat(el.value) || 0 : el.value.trim(); saveSettings(); toast('Saved');
  }));
  $('#s-vatOnFees').addEventListener('change', (e) => { S.vatOnFees = e.target.checked; saveSettings(); toast('Saved'); });
  $('#s-autoDecimal').addEventListener('change', (e) => { S.autoDecimal = e.target.checked; saveSettings(); toast('Saved'); });
  $('#s-costVat').addEventListener('change', (e) => { S.costVat = e.target.value; saveSettings(); toast('Saved'); });
  $('#s-defaultMode').addEventListener('change', (e) => { S.defaultMode = e.target.value; saveSettings(); toast('Saved'); });
  $('#s-ipBrands').addEventListener('change', (e) => { S.ipBrands = e.target.value; saveSettings(); toast('Saved'); });
  $('#s-test').addEventListener('click', async () => {
    S.key = $('#s-key').value.trim(); saveSettings();
    const out = $('#s-status'); out.textContent = 'Testing…'; out.className = 'status';
    try {
      const j = await api('/api/ping');
      await loadSync();
      const bits = [j.credentials ? 'SP-API keys ✓' : 'SP-API keys missing', j.sellerId ? 'Seller ID ✓' : 'SELLER_ID missing', SYNC.configured ? 'History sync ✓' : 'History sync not set up'];
      out.textContent = 'Connected · ' + bits.join(' · ');
      out.className = 'status ' + (j.credentials && j.sellerId ? 'v-g' : 'v-a');
    } catch (e) { out.textContent = e.message; out.className = 'status v-r'; }
  });
}

// ---- scan ----
let scanner = null;
function stopScanner() {
  if (scanner) { const s = scanner; scanner = null; s.stop().then(() => s.clear()).catch(() => {}); }
}
function loadScript(src) {
  return new Promise((res, rej) => {
    if ($(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load scanner'));
    document.head.appendChild(s);
  });
}
async function viewScan() {
  currentView = 'scan';
  view().innerHTML = panel('scan', ICON.scan, 'Scan barcode', `
    <div id="reader"></div>
    <p class="empty" id="scan-msg">Point the camera at a barcode</p>
    <form id="manual" class="money" style="margin-top:6px"><span class="cur">#</span><input id="manual-code" inputmode="numeric" placeholder="Or type the barcode"><button class="btn primary" style="border-radius:0">Go</button></form>`);
  bindPanels();
  $('#manual').addEventListener('submit', (e) => { e.preventDefault(); const c = $('#manual-code').value.trim(); if (c) location.hash = '#/q/' + encodeURIComponent(c); });
  try {
    await loadScript('https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js');
    if (currentView !== 'scan') return;
    const F = window.Html5QrcodeSupportedFormats;
    scanner = new window.Html5Qrcode('reader', {
      formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128],
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      verbose: false,
    });
    await scanner.start({ facingMode: 'environment' }, { fps: 12, qrbox: { width: 280, height: 140 } }, (code) => {
      if (navigator.vibrate) navigator.vibrate(60);
      stopScanner();
      location.hash = '#/q/' + encodeURIComponent(code);
    }, () => {});
  } catch (e) {
    $('#scan-msg').textContent = 'Camera unavailable: ' + (e.message || e) + '. Type the barcode instead.';
  }
}

// ---------------- quick mode ----------------
function applyQuickMode() {
  const on = document.body.classList.contains('quick');
  if (!on) return;
  $$('.panel[data-panel]').forEach((s) => s.classList.toggle('collapsed', !['details', 'quick', 'offers'].includes(s.dataset.panel)));
}
$('#btn-quick').addEventListener('click', () => {
  const on = document.body.classList.toggle('quick');
  LS.set('ftc_quick', on);
  if (on) { applyQuickMode(); toast('Quick mode on'); }
  else { const st = LS.get('ftc_panels', {}); $$('.panel[data-panel]').forEach((s) => s.classList.toggle('collapsed', !!st[s.dataset.panel])); toast('Quick mode off'); }
});
if (LS.get('ftc_quick', false)) document.body.classList.add('quick');

// ---------------- router ----------------
function route() {
  stopScanner();
  if (!EMBED && !/^#\/(scan|q\/)/.test(location.hash)) LS.set('ftc_last', { hash: location.hash, at: Date.now() });
  const h = location.hash.slice(1) || '/';
  const parts = h.split('/').filter(Boolean);
  const name = parts[0] || 'home';
  setNav({ p: 'home', q: 'home' }[name] || name);
  window.scrollTo(0, 0);
  switch (name) {
    case 'p': return viewProduct(decodeURIComponent(parts[1] || ''), parts[2] === 'refresh');
    case 'q': return viewSearch(decodeURIComponent(parts.slice(1).join('/')));
    case 'history': return viewHistory();
    case 'settings': return viewSettings();
    case 'scan': return viewScan();
    default: return viewHome();
  }
}
window.addEventListener('hashchange', route);

// Pull down at the top of the page to refresh (there's no browser reload button in the home-screen app)
(() => {
  const el = document.getElementById('ptr');
  let y0 = null, dy = 0, busy = false;
  window.addEventListener('touchstart', (e) => {
    if (busy || window.scrollY > 0 || e.touches.length !== 1 || currentView === 'scan') { y0 = null; return; }
    if (e.target.closest('input, select, textarea, .otable')) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0;
  }, { passive: true });
  window.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 0 && window.scrollY <= 0) {
      const pull = Math.min(90, dy * 0.5);
      el.style.transform = `translate(-50%, ${pull}px)`;
      el.style.opacity = Math.min(1, pull / 45);
      el.classList.toggle('ready', pull >= 60);
    }
  }, { passive: true });
  window.addEventListener('touchend', () => {
    if (y0 == null) return;
    const go = Math.min(90, dy * 0.5) >= 60;
    y0 = null;
    if (!go) { el.style.transform = ''; el.style.opacity = 0; el.classList.remove('ready'); return; }
    busy = true; el.classList.add('spin');
    if (navigator.vibrate) navigator.vibrate(10);
    const done = () => { busy = false; el.classList.remove('spin', 'ready'); el.style.transform = ''; el.style.opacity = 0; };
    if (currentView === 'product' && P) { location.hash = '#/p/' + P.asin + '/refresh'; setTimeout(done, 900); }
    else { route(); setTimeout(done, 500); }
  });
})();

$('#search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('#search-input').value.trim();
  if (!q) return;
  $('#search-input').blur();
  const target = '#/q/' + encodeURIComponent(q);
  if (location.hash === target) route(); else location.hash = target;
});
$('#btn-back').addEventListener('click', () => history.back());
$('#btn-fwd').addEventListener('click', () => history.forward());
$('#btn-copy-row').addEventListener('click', copyRow);

// Chrome extension side panel sends lookups via postMessage
window.addEventListener('message', (e) => {
  // messages come from the FTC Chrome extension's content script on Amazon listings
  if (!(String(e.origin).startsWith('chrome-extension://') || e.origin === 'https://www.amazon.co.uk')) return;
  const d = e.data || {};
  if (d.type === 'ftc-page' && d.asin) {
    if (d.sellers) { Object.assign(SELLERS, d.sellers); LS.set('ftc_sellers', SELLERS); }
    PAGE[d.asin] = { bought: d.bought || PAGE[d.asin]?.bought || null, stock: d.stock || PAGE[d.asin]?.stock || null };
    if (P && P.asin === d.asin && currentView === 'product') {
      if (d.bought) P.bought = d.bought;
      if (d.stock && d.stock.length) P.stock = d.stock;
      saveHistory(P); update();
    }
    return;
  }
  if (d.type === 'ftc-lookup' && d.q) {
    const q = String(d.q).trim();
    if (P && P.asin === q.toUpperCase() && currentView === 'product') return;
    location.hash = /^B0[A-Z0-9]{8}$/i.test(q) ? '#/p/' + q.toUpperCase() : '#/q/' + encodeURIComponent(q);
  }
});

loadSync();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadSync(); });
const startQ = params.get('q');
const last = LS.get('ftc_last', null);
if (!startQ && !location.hash && (STANDALONE || params.get('app') === '1') && last?.hash && Date.now() - last.at < 6 * 3600e3) {
  history.replaceState(null, '', '/' + last.hash);
}
if (startQ) location.hash = /^B0[A-Z0-9]{8}$/i.test(startQ) ? '#/p/' + startQ.toUpperCase() : '#/q/' + encodeURIComponent(startQ);
else route();
function sendLayout() {
  if (EMBED && window.parent !== window) window.parent.postMessage({ type: 'ftc-layout', side: S.panelSide, width: S.panelWidth }, '*');
}
if (EMBED && window.parent !== window) { window.parent.postMessage({ type: 'ftc-ready' }, '*'); sendLayout(); }
})();

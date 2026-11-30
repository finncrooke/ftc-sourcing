// Demo data modelled on a real lookup, so the UI and maths can be checked without SP-API keys.
const r2 = (n) => Math.round(n * 100) / 100;

export function demoFee(price) {
  return { price, referral: r2(price * 0.13), fba: 3.44, closing: 0, other: 0, tax: 0 };
}

export function demoProduct() {
  const prices = [19.99, 21.58, 21.58, 23.99, 24.48, 24.99, 24.99, 24.99, 27.99];
  const offers = prices.map((price, i) => ({
    sellerId: i === 0 ? 'A3P5ROKL5A1OLE' : 'DEMO' + i,
    type: i === 0 ? 'AMZ' : 'FBA',
    price,
    buyBox: i === 0,
    mine: i === 4,
    prime: true,
    feedbackPct: i === 0 ? null : 90 + i,
    feedbackCount: i === 0 ? null : 120 * i,
  }));
  return {
    asin: 'B0F1YWGZYQ',
    title: 'Shark 4970YY200UK StainStriker Formula Bundle 946ml Oxy Multiplier Refill and Deep Clean Formula (DEMO DATA)',
    brand: 'Shark',
    manufacturer: 'Shark',
    image: null,
    ean: '0622356304177',
    productType: 'CLEANING_AGENT',
    category: 'Grocery',
    categoryGroup: 'grocery_display_on_website',
    bsr: 2000,
    subCategory: { title: 'Carpet Cleaners', rank: 12 },
    dims: { l: 30, w: 22, h: 14, kg: 2.1 },
    variations: null,
    dgRegulation: ['not_applicable'],
    batteries: false,
    offers: { offers, total: 9, counts: { AMZ: 1, FBA: 8, FBM: 0 }, buyBoxPrice: 19.99, listPrice: null, salesRank: 2000 },
    fees: [...new Set(prices)].map(demoFee),
    restrictions: { status: 'eligible', reasons: [] },
    inbound: { eligible: true, reasons: [] },
    errors: {},
    stock: [2, 2, 7, 18, 24, 14, 4, 5, 5].map((max, i) => ({ id: i === 0 ? 'A3P5ROKL5A1OLE' : 'DEMO' + i, price: prices[i], max })),
    checkedAt: Date.now(),
    demo: true,
  };
}


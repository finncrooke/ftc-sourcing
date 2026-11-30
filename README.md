# FTC Sourcing

Personal Amazon UK sourcing tool (SellerAmp-style): product details, quick info, alerts, live offers, ranks/estimates and a profit calculator. Web app + Chrome extension side panel. Data comes from Amazon SP-API using your own seller account.

## Deploy (Vercel)
1. Import this repo in Vercel (Add New → Project). Framework preset: **Other**. Output directory: `public`. No build command.
2. Settings → Environment Variables (Production):
   - `LWA_CLIENT_ID` — SP-API app LWA client ID
   - `LWA_CLIENT_SECRET` — LWA client secret
   - `LWA_REFRESH_TOKEN` — refresh token from self-authorising the app
   - `SELLER_ID` — your Merchant Token (Seller Central → Settings → Account Info → Business Information → Merchant Token)
   - `APP_PASSWORD` — any password; you enter it once in the app's Settings
3. Redeploy after adding variables.

SP-API roles needed on the app: Product Listing (catalog, restrictions), Pricing (offers, fees), Amazon Fulfillment (FBA inbound eligibility — optional).

## Chrome extension
`chrome://extensions` → Developer mode → Load unpacked → select the `extension` folder. Set the site address in the extension's Options if it isn't `https://ftc-sourcing.vercel.app`. Click the FTC icon to open the side panel; it follows the Amazon product page you're on. Right-click any selected ASIN/EAN → "Look up in FTC".

## Notes
- Est. Sales is a rough BSR curve, not Keepa data.
- Stock levels per seller aren't available from SP-API, so the Offers table shows price/profit/ROI only.
- Type `demo` in the search box to see the layout without API keys.

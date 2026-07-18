# 💠 Digipin

Landing page + shop for **Digipin** digital gift vouchers. Built with Next.js 14 (App Router), TailwindCSS, TypeScript, Framer Motion, and Supabase.

## 🚀 Getting Started

```bash
npm install
npm run dev
```

Open http://localhost:3000 to view the site.

## ⚙️ Before you deploy

Edit the constants at the top of `app/page.tsx`:

```ts
const BRAND            = 'Digipin';
const CONTACT_EMAIL    = 'support@digipin.io';
const X_LINK           = 'https://x.com/digipin';
const IG_LINK          = 'https://instagram.com/digipin';
const PARTNER_COUNT    = 250;          // ← real number of redemption partners
const VALIDITY_MONTHS  = 36;
const DELIVERY_MINUTES = 5;

const IBAN          = 'DE00 0000 0000 0000 0000 00'; // ← eintragen
const IBAN_HOLDER    = 'Digipin GmbH';                 // ← eintragen
const BTC_WALLET     = 'bc1qc0ypgu2ctjap23rc8ec4afj25pyleh6pk92pma'; // ← TODO: eigene Wallet eintragen, aktuell noch aus altem Projekt übernommen
const BTC_EUR_RATE   = 58000;          // grober Kurs für Anzeige, KEIN Live-Feed
```

⚠️ **Vor dem Live-Schalten:** IBAN, IBAN_HOLDER, BTC_WALLET und PARTNER_COUNT sind noch Platzhalter/übernommene Werte — mit echten Daten ersetzen.

## 🔑 Environment variables (Supabase)

Create a `.env.local` file (not committed) with:

```
NEXT_PUBLIC_SUPABASE_URL=https://qrdvrkqcbtrfkixrzzdm.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_OXfSoKi-kf9syHWJy4c15w_F5NeNVWu
```

These are used client-side to log orders to Supabase (see `makeOrderRef()` / order submit logic in `app/page.tsx`). Without them, the order form still works but nothing gets persisted to a database.

**On Vercel:** add the same two variables under *Project → Settings → Environment Variables* (Production + Preview). `.env.local` is only for local `npm run dev` — Vercel does not read it from the repo, it needs the vars set in the dashboard (or via `vercel env add`).

## 📦 Deployment

1. Push this repo to GitHub
2. Import it into Vercel
3. Add the Supabase env vars above in Vercel project settings
4. Deploy

## ✨ Features

- Animated hero with canvas "digital pin" field effect
- Sticky nav with mobile menu
- Animated stats counter
- Voucher shop with cart + checkout (bank transfer / Bitcoin)
- Supabase order logging
- FAQ section

---

© 2026 Digipin

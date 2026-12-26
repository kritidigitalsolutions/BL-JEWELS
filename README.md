# BL Jewels — Heritage Fine Jewellery Platform

> *"Purity with Auspiciousness"* ✦ BIS 916 Hallmark Gold, Polki Jadau & Certified Diamond Jewellery

A full-stack luxury jewellery e-commerce platform built with a **3-tier architecture**:
- **Customer Storefront (`/client`)** — `https://bljewels.in` (Local: `http://localhost:5173`)
- **Executive Admin Portal (`/admin`)** — `https://admin.bljewels.in` (Local: `http://localhost:5174`)
- **Backend REST API (`/server`)** — `https://server.bljewels.in` (Local: `http://localhost:5000`)

---

## ✦ Architecture & Tech Stack

| App | Framework & Tooling | Purpose |
| :--- | :--- | :--- |
| **`/client`** | React 19, Vite 8, Tailwind CSS 3, Zustand, Framer Motion, React Router 7 | Luxury storefront, mobile bottom navbar, live bullion ticker, Shagun Gullak 10+1 enrollment & account dashboard |
| **`/admin`** | React 18, Vite 8, Tailwind CSS 3, Recharts, Zustand, Lucide React | Decoupled executive CMS for catalog, orders, Shagun Gullak KYC/drop-offs, GoldAPI rates, banners, blogs & SEO |
| **`/server`** | Node.js (ESM), Express 4, MongoDB + Mongoose 9, JWT Cookies, Nodemailer, Razorpay, Cloudinary | Modular REST API (`/api/v1/*`), 30s OTP cooldowns, AES-256 encrypted API key storage & automated Gullak reminder cron |

---

## ✦ Key Features

### 1. Customer Storefront (`/client`)
- **Luxury Design System**: Deep Crimson (`#930303`), Champagne Gold (`#C9A44A`), Warm Pearl (`#FAF7F2`), paired with Cormorant Garamond / Bodoni Moda & DM Sans typography.
- **Shop & Catalog**: Metal & Karat filters (24K, 22K 916, 18K 750, 14K), Occasions, Price Range, Smart Search (`Cmd/Ctrl + K`), Wishlist, Multi-angle Product Gallery & EMI preview.
- **Cart & Checkout**: Slide-over cart drawer, festive coupon validation, 3% GST calculation, Razorpay UPI/Card/Netbanking & Bank Transfer verification, order invoices & Blue Dart tracking.
- **Mobile Experience**: Dedicated mobile bottom navigation bar (`MobileBottomNav`), responsive collection carousels, and clean drawer views.
- **Email OTP Auth & Account Hub**: Real Gmail SMTP OTP authentication (30s resend cooldown), Profile, Address Book, Orders, Support Tickets, and Shagun Gullak Tracker.

### 2. Shagun Gullak (10+1 Gold & Diamond Savings Plan)
- **Interactive 10+1 Calculator**: Live Gold & Emerald donut chart, slider, presets, and redemption milestone previews (`11th Month: 100% Off`, `8th Month: 50% Off`, `6th Month: 25% Off`).
- **2-Page KYC Enrollment (`Page 1` & `Page 2`)**:
  - **Page 1**: Subscriber details, Email OTP verification (no mobile OTP needed), DOB (18+ validation), Residential Address, Aadhaar Front/Back & PAN Card uploads with full field-level validation alerts.
  - **Page 2**: **Optional Nominee** during signup (can be skipped and added later in **My Account → Shagun Gullak**, mandatory before redemption).
  - **Mid-Step Auto-Save & Same-Number Resume**: Entering the same 10-digit mobile number automatically restores saved progress and resumes right from the pending page (`Page 1` or `Page 2`).
- **Admin Drop-Off Funnel & Marketing Tools**: Tracks `Page 1` / `Page 2` drop-offs, `Went Back (2 → 1)` events, missing fields, Call / WhatsApp / Email follow-up links, CSV export, KYC review workflow, offline payment recording, 3x/day due reminders, and 60-day Deleted Trace Vault.

### 3. Live Bullion Rates & GoldAPI Controls
- **Dual Bullion Marquee & Live Board (`/live-rate`)**: Bidirectional Gold & Silver spot rates synced via GoldAPI.io (4-hour cache cycle).
- **Storefront Visibility ON/OFF Toggles**: Instant toggles in Admin (**Gold API & Rates**) to temporarily hide the Homepage Marquee and/or Header **"Today's Gold Rate"** badge if API quota limits are reached.

### 4. Security, SEO & Deployment Readiness
- Helmet security headers, multi-origin CORS (`bljewels.in`, `admin.bljewels.in`, `localhost`), HTTP-only refresh cookies, AES-256-GCM encrypted GoldAPI credentials.
- Apache SPA `.htaccess` fallback rewrites in `client/public/` and `admin/public/`.
- Dedicated `robots.txt` for storefront (`Allow: /`, private routes disallowed) and strict `Disallow: /` for `admin` and `server`.

---

## ✦ API Route Prefixes (`/api/v1`)

| Prefix | Module |
| :--- | :--- |
| `/api/v1/auth` | Email OTP auth, JWT refresh, Admin dual login & sidebar badges |
| `/api/v1/products`, `/categories`, `/occasions` | Fine jewellery catalog & metal/occasion taxonomy |
| `/api/v1/orders`, `/payments` | Checkout, Razorpay verification, bank proof & order tracking |
| `/api/v1/gullak` | Config, Click-to-Pay lookup, draft auto-save/resume, KYC, nominee & admin management |
| `/api/v1/rates`, `/gold-rates` | Live MCX/GoldAPI feed, encrypted credentials & display visibility toggles |
| `/api/v1/banners`, `/coupons`, `/offers` | Homepage banners, festive popups & promo codes |
| `/api/v1/blogs`, `/reviews`, `/tickets`, `/legal`, `/subscribers` | Editorial journal, customer reviews, support desk, legal CMS & newsletter |
| `/api/v1/settings`, `/users`, `/upload`, `/ai` | Store settings, user vault, Cloudinary media uploads & AI search/copy helpers |

---

## ✦ Local Development Setup

### Prerequisites
- Node.js `22.x` (or `>= 20.x`)
- MongoDB Atlas URI (falls back gracefully to in-memory storage when `MONGO_URI` is unset for local testing)

### 1. Backend Server (`/server`)
```bash
cd server
npm install
# Configure server/.env (see server/.env.example)
npm run dev
# Runs on http://localhost:5000 (Health: http://localhost:5000/api/v1/health)
```

### 2. Customer Storefront (`/client`)
```bash
cd client
npm install
npm run dev
# Runs on http://localhost:5173
```

### 3. Executive Admin Portal (`/admin`)
```bash
cd admin
npm install
npm run dev
# Runs on http://localhost:5174
```

### 4. Production Build Checks
```bash
npm --prefix server run build   # node --check src/server.js
npm --prefix client run build   # vite build -> client/dist
npm --prefix admin run build    # vite build -> admin/dist
```

---

## ✦ Hosting & Deployment Layout

- **Storefront (`bljewels.in`)**: Root `client`, Framework `Vite`, Build `npm run build`, Output `dist`
- **Admin Portal (`admin.bljewels.in`)**: Root `admin`, Framework `Vite`, Build `npm run build`, Output `dist`
- **API Backend (`server.bljewels.in`)**: Root `server`, Framework `Express`, Node `22.x`, Entry `src/server.js`, Start `npm start`, Build `npm run build`

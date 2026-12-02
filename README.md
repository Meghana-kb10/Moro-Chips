# MORO Chips — Clean-Label D2C Snack Commerce & Operations Platform

> **Zero Palm Oil · 100% Cold-Pressed Savory Snacks · Batch-Level NABL Lab Traceability**

**Live Storefront:** https://moro-snack-commerce.vercel.app

MORO Chips is a full-stack Indian D2C e-commerce storefront and operations platform for air-popped chips and baked millet namkeens finished in cold-pressed groundnut and white sesame oils.

---

## Key Features

### Customer Storefront (`src/`)
- **Discovery & Merchandising**: Hero slideshow, category showcase, **Crowd Favourites** 4-column grid, **Our Oils** culinary/lab proof page, and **2-Min Recipes**.
- **Shop All & Best Sellers**: Sticky filter sidebar (format, cold-pressed oil, Peanut-Free, Gluten-Free, Onion-Garlic Free, High-Protein, High-Fibre, spice level, and craving/occasion), search, sorting, and removable filter chips.
- **Build Your Box (BYOB)**: 4 / 6 / 8 / 10-pack custom carton builder with tiered savings (up to 12% off), volumetric carton fitting, and fragility nudges for airy chip pouches.
- **Zero-Login QR Batch Passport (`#/verify`)**: Look up any batch code (e.g., `KCH-2611-MAS01` / `MRO-2611-MAS01`) to inspect oil pressing dates, GC-FID 0.00% palm oil results, Peroxide Value, Aflatoxin, and downloadable JSON/QR assets.
- **OTP Auth, Checkout & Account**: Phone OTP authentication, saved addresses, coupon validation (`QR100-MORO`, `PREPAID40`, `MORO10`), GST invoice split, COD/RTO risk scoring, and order tracking.

### Backend & Operations API (`moro-api/`)
- **Transactional FEFO Inventory**: `SELECT ... FOR UPDATE` batch allocation by earliest expiry (`product_batches`), automatic reservation holds, and strict non-restockable `RETURN_UNSELLABLE` food safety rules for returns/complaints.
- **Carton Matching & Fulfilment**: 5-ply shipper matching (`CARTON_1KG`–`CARTON_2KG_B`), Shiprocket webhook handling, and PDF tax invoice & shipping label generation (`pdf-lib`).
- **Admin & Ops Console (`#/admin`)**: 7-role RBAC (`SUPER_ADMIN`, `PRODUCT_MANAGER`, `INVENTORY_MANAGER`, `OPERATIONS_MANAGER`, `MARKETING_MANAGER`, `CUSTOMER_SUPPORT`, `CUSTOMER`) with immutable `audit_logs`.
- **Documentation**: See [moro-api/API_DOCS.md](moro-api/API_DOCS.md) and [moro-api/DEPLOYMENT.md](moro-api/DEPLOYMENT.md).

---

## Tech Stack

| Layer | Stack |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4 |
| **Backend** | Node.js 22, Express, TypeScript, Zod, Pino, `jose` JWT |
| **Database & Cache** | PostgreSQL 16 (Prisma ORM), Redis 7 (`ioredis`) |
| **Testing** | Vitest (unit, API integration, concurrency & 1,000-request load benchmark) |
| **Deployment** | Docker Compose (`postgres`, `redis`, `moro-api`, Nginx), Vercel |

---

## Project Structure

```text
moro-snack-commerce/
├── src/                        # React SPA (pages, components, API clients, styles)
├── public/                     # Static favicon & metadata
├── moro-api/                   # Express + Prisma + Redis backend API
│   ├── prisma/
│   │   ├── schema.prisma       # PostgreSQL schema
│   │   └── migrations/         # Baseline migration (0001_init)
│   ├── src/
│   │   ├── db/seed.ts          # Idempotent database seed script
│   │   ├── routes/             # REST endpoints (catalog, auth, orders, batches, admin, etc.)
│   │   ├── services/           # FEFO, pricing, volumetric, GST, invoice, QR, COD risk
│   │   └── workers/            # Background workers (reservation expiry, QR scan flush)
│   └── tests/                  # Unit, integration & concurrency tests
├── Dockerfile                  # Frontend Nginx container
├── nginx.conf                  # SPA routing + /api reverse proxy
├── docker-compose.yml          # Local dev PostgreSQL 16 + Redis 7
├── docker-compose.prod.yml     # Full production container stack
└── vercel.json                 # Vercel Vite SPA configuration
```

---

## Local Development

### 1. Start PostgreSQL & Redis
```bash
docker compose up -d
```

### 2. Configure & Start Backend (`moro-api`)
```bash
cd moro-api
cp .env.example .env
pnpm install
npx prisma generate
pnpm db:migrate:deploy
pnpm db:seed
pnpm dev
```
The API listens on `http://localhost:4000` (`GET /health` verifies PostgreSQL and Redis).

### 3. Start Frontend
```bash
cd ..
cp .env.example .env.local
pnpm install
pnpm dev
```
The storefront runs on `http://localhost:8443`.

---

## Testing & Verification

### Backend Tests (`moro-api`)
```bash
cd moro-api
pnpm typecheck
pnpm build
pnpm test
```
Runs 10 Vitest suites (30 tests) covering unit pricing/volumetrics, catalog/BYOB APIs, OTP auth & checkout, FEFO batch allocation, 7-role RBAC, carton/PDF invoicing, COD/RTO & complaints, growth/analytics, and 200-worker concurrency benchmarks.

### Frontend Build
```bash
npx tsc --noEmit
pnpm build
```

---

## Production Deployment

- **Full-Stack Docker (`moro-web` + `moro-api` + `postgres` + `redis`)**:
  ```bash
  docker compose -f docker-compose.prod.yml up -d --build
  ```
- **Vercel Frontend**: Configured via [vercel.json](vercel.json). Set `VITE_API_BASE_URL` in Vercel Project Settings to point to your publicly hosted `moro-api` URL for live database persistence.
- **Production Secrets**: Populate `JWT_SECRET`, `POSTGRES_PASSWORD`, `CASHFREE_*`, `SHIPROCKET_*`, `WHATSAPP_PROVIDER_KEY`, and `SMS_PROVIDER_KEY` per [moro-api/DEPLOYMENT.md](moro-api/DEPLOYMENT.md).

# MORO API Endpoint Reference

Base URL (Development): `http://localhost:4000`
All monetary fields are integer **paise** (`6500` = `₹65.00`). Authenticated routes accept `moro_session` HTTP-only cookies or `Authorization: Bearer <jwt>`.

## Health & Catalog (Phase 2)
- `GET /health` — Verifies live PostgreSQL (`SELECT 1`) and Redis (`PING`).
- `GET /api/products` — Query params: `category`, `format`, `oilType`, `spiceLevel`, `peanutFree`, `sesameFree`, `glutenFree`, `onionGarlicFree`, `highProtein`, `highFibre`, `craving`, `minPricePaise`, `maxPricePaise`, `inStockOnly`, `search`, `sort`, `page`, `limit`.
- `GET /api/products/:slug` — Product detail + verified ingredient breakdown + active FEFO batch + `isSampleReport`.
- `GET /api/boxes/tiers` — Active BYOB tier rules (`BOX_4`–`BOX_10`).
- `POST /api/boxes/quote` / `POST /api/boxes/validate` — Authoritative BYOB price, discount, volumetric carton, fragility & stock validation.
- `POST /api/cart/validate` — Full cart total, coupon non-stacking rule, free shipping (`₹699+`), free gift (`₹899+`), 5% GST split.

## Auth, Addresses, Orders & Payments (Phase 3)
- `POST /api/auth/send-otp` — Redis-rate-limited OTP generation (`devOtp` visible only when `NODE_ENV !== 'production'`).
- `POST /api/auth/verify-otp` — Verifies OTP and sets HTTP-only `moro_session` cookie.
- `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me`.
- `GET/POST/PATCH/DELETE /api/addresses`, `POST /api/addresses/:id/default`.
- `POST /api/checkout/validate`, `POST /api/orders` (idempotent + transactional FEFO reserve), `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/cancel`, `GET /api/orders/:id/invoice.pdf`.
- `POST /api/payments/create`, `POST /api/payments/webhook` (HMAC-SHA256 verified + idempotent), `GET /api/payments/:id`.

## Batches, Lab Reports & QR Verification (Phase 4)
- `GET /api/batches/verify/:batchCode` — Public batch & lab passport verification; records `qr_scan_events` and emits mandatory `isSampleReport` warning.
- `GET /api/batches/:batchCode/qr?format=svg|png` — Generates scannable QR image.
- `GET /api/batches/:batchCode/report` — Downloadable lab test attachment.

## Admin Console & RBAC (Phase 5)
Protected by `requireAuth`, `requireStaff`, and `requireRoles(...)` across all 7 RBAC roles:
- `GET /api/admin/overview`
- `GET/PATCH /api/admin/products`, `GET/PATCH /api/admin/categories`
- `GET /api/admin/inventory`, `POST /api/admin/inventory/adjust`
- `GET /api/admin/batches`, `POST /api/admin/batches/:id/lab-reports`
- `GET /api/admin/orders`, `PATCH /api/admin/orders/:id/status`
- `GET /api/admin/customers`, `GET/PATCH /api/admin/staff`, `GET /api/admin/audit-logs`

## Fulfilment, COD/RTO, NDR & Complaints (Phase 6 & 7)
- `GET /api/shipments/serviceability`, `POST /api/admin/shipments`, `GET /api/shipments/:id`, `GET /api/shipments/:id/label.pdf`, `POST /api/webhooks/shipping`.
- `POST /api/cod/evaluate`, `POST /api/orders/:id/cod-confirm`, `POST /api/orders/:id/ndr-instructions`, `POST /api/admin/orders/:id/ndr-reattempt`.
- `POST/GET /api/complaints`, `GET /api/admin/complaints`, `PATCH /api/admin/complaints/:id/resolve` (returned food strictly recorded as `RETURN_UNSELLABLE`, never auto-restocked).

## Growth & Analytics (Phase 8)
- `GET/POST/PATCH /api/subscriptions`, `GET /api/admin/subscriptions`.
- `GET /api/rewards`, `POST /api/rewards/credit-order`, `POST /api/coupons/validate`, `GET/POST /api/admin/coupons`.
- `GET /api/admin/qr-campaigns`, `GET /api/admin/analytics`.

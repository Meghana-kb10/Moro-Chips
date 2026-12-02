# MORO Chips — Deployment & Operations Runbook

## 1. Environments
- **Development**: `moro-api/.env` (`NODE_ENV=development`, `PORT=4000`, Postgres `:5442`, Redis `:6385`).
- **Staging / Production**: Provision managed PostgreSQL 16 + Redis 7, inject secrets via vault/CI (never commit `.env`), set `NODE_ENV=production` so `devOtp` is suppressed and `Secure` cookies are enforced over HTTPS.

## 2. Environment Variable Validation
On startup, `src/config/env.ts` validates `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET` (minimum 16 chars; use >=32 random bytes in prod), `PORT`, `FRONTEND_URL`, and optional gateway credentials (`CASHFREE_*`, `SHIPROCKET_*`, `WHATSAPP_*`). Boot fails fast on missing critical variables.

## 3. Database Migrations, Seeding & Backup Strategy
- **Never run destructive resets in production.** Always apply forward migrations: `pnpm db:migrate:deploy`.
- **Idempotent Seed**: Run `pnpm db:seed` on a fresh database to populate categories, cartons, box tiers, SKUs, sample batches/lab reports, coupons, platform settings, and staff accounts (`upsert` only; never overwrites live data).
- **Automated Daily Backup**:
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --no-owner -f "moro_backup_$(date +%F).dump"
  ```
- Retain daily backups for 30 days + pre-release snapshot before every migration.

## 4. Build, Verification & Container Stack
```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```
For full-stack containerized staging/production deployment from `moro-snack-commerce/`:
```bash
docker compose -f docker-compose.prod.yml up -d --build
```
Copy `.env.example` and `moro-api/.env.example` before deploying and populate production secrets (`JWT_SECRET`, `POSTGRES_PASSWORD`, `CASHFREE_*`, `SHIPROCKET_*`, `WHATSAPP_PROVIDER_KEY`).
To rollback a failed deployment: revert application container tag, restore pre-migration `pg_dump` snapshot only if backward-incompatible DDL was introduced, and verify `GET /health` returns `{ postgres: "ok", redis: "ok" }`.

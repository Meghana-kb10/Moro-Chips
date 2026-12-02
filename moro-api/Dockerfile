FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache openssl && corepack enable

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile
RUN npx prisma generate

FROM deps AS build
COPY tsconfig.json ./
COPY src ./src
RUN pnpm build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl && corepack enable && addgroup -S moro && adduser -S moro -G moro

COPY --from=deps --chown=moro:moro /app/package.json ./
COPY --from=deps --chown=moro:moro /app/pnpm-lock.yaml ./
COPY --from=deps --chown=moro:moro /app/pnpm-workspace.yaml ./
COPY --from=deps --chown=moro:moro /app/node_modules ./node_modules
COPY --from=deps --chown=moro:moro /app/prisma ./prisma
COPY --from=build --chown=moro:moro /app/dist ./dist

USER moro
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=25s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/health || exit 1

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/db/seed.js && node dist/index.js"]

import { addressesRouter } from './routes/addresses.js'
import { adminRouter } from './routes/admin/index.js'
import { analyticsRouter } from './routes/analytics.js'
import { authRouter } from './routes/auth.js'
import { batchesRouter } from './routes/batches.js'
import { boxesRouter } from './routes/boxes.js'
import { cartRouter } from './routes/cart.js'
import { checkoutRouter } from './routes/checkout.js'
import { codRtoRouter } from './routes/codRto.js'
import { complaintsRouter } from './routes/complaints.js'
import { contentRouter } from './routes/content.js'
import { growthRouter } from './routes/growth.js'
import { ordersRouter } from './routes/orders.js'
import { paymentsRouter } from './routes/payments.js'
import { productsRouter } from './routes/products.js'
import { shipmentsRouter } from './routes/shipments.js'
import { subscriptionsRouter } from './routes/subscriptions.js'
import { createApp } from './app.js'
import { env } from './config/env.js'
import { ensureSequencesReady } from './db/ensureSequences.js'
import { disconnectPrisma } from './db/prisma.js'
import { redis } from './db/redis.js'
import { logger } from './utils/logger.js'
import { startBackgroundWorkers } from './workers/backgroundWorkers.js'

export function buildFullApp() {
  void ensureSequencesReady().catch(() => {})
  return createApp((app) => {
    app.use('/api/auth', authRouter)
    app.use('/api/addresses', addressesRouter)
    app.use('/api/admin', adminRouter)
    app.use('/api/batches', batchesRouter)
    app.use('/api/products', productsRouter)
    app.use('/api/boxes', boxesRouter)
    app.use('/api/cart', cartRouter)
    app.use('/api/checkout', checkoutRouter)
    app.use('/api/orders', ordersRouter)
    app.use('/api/payments', paymentsRouter)
    app.use('/api', shipmentsRouter)
    app.use('/api', codRtoRouter)
    app.use('/api', complaintsRouter)
    app.use('/api', subscriptionsRouter)
    app.use('/api', growthRouter)
    app.use('/api', contentRouter)
    app.use('/api/admin', analyticsRouter)
  })
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop() || 'index.ts')
if (isMain || process.env.START_API_SERVER !== 'false') {
  if (!process.env.VITEST) {
    ensureSequencesReady()
      .then(() => {
        const app = buildFullApp()
        const server = app.listen(env.PORT, '0.0.0.0', 2048, () => {
          logger.info(`MORO API listening on http://localhost:${env.PORT}`)
        })
        server.keepAliveTimeout = 65_000
        server.headersTimeout = 66_000
        server.requestTimeout = 30_000

        const stopWorkers = startBackgroundWorkers()

        const shutdown = async (signal: string) => {
          logger.info({ signal }, 'Graceful shutdown initiated')
          await stopWorkers()
          await new Promise<void>((resolve) => server.close(() => resolve()))
          await disconnectPrisma()
          await redis.quit().catch(() => {})
          process.exit(0)
        }
        process.on('SIGTERM', () => void shutdown('SIGTERM'))
        process.on('SIGINT', () => void shutdown('SIGINT'))
      })
      .catch((err) => {
        logger.error({ err: (err as Error).message }, 'Failed to start MORO API')
        process.exit(1)
      })
  }
}

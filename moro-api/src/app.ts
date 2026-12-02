import compression from 'compression'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type RequestHandler } from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import { prisma } from './db/prisma.js'
import { redis } from './db/redis.js'
import { errorHandler } from './middleware/errorHandler.js'
import { createRedisRateLimiter } from './middleware/rateLimiter.js'

const apiRateLimiter = createRedisRateLimiter({
  keyPrefix: 'global',
  windowSec: 60,
  maxRequests: 2000,
})

export function createApp(mountRoutes?: (app: express.Express) => void): express.Express {
  const app = express()
  app.set('trust proxy', 1)

  app.use(compression())
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  app.use(
    cors({
      origin: [env.FRONTEND_URL, 'http://localhost:8443', 'http://127.0.0.1:8443'],
      credentials: true,
    }),
  )
  app.use('/api', apiRateLimiter)
  app.use(cookieParser())
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        ;(req as unknown as { rawBody?: Buffer }).rawBody = buf
      },
    }),
  )

  const healthHandler: RequestHandler = async (_req, res) => {
    let pgStatus = 'down'
    let redisStatus = 'down'
    try {
      await prisma.$queryRaw`SELECT 1`
      pgStatus = 'ok'
    } catch {
      pgStatus = 'error'
    }
    try {
      const pong = await redis.ping()
      if (pong === 'PONG') redisStatus = 'ok'
    } catch {
      redisStatus = 'error'
    }

    const healthy = pgStatus === 'ok' && redisStatus === 'ok'
    res.status(healthy ? 200 : 503).json({
      ok: healthy,
      service: 'moro-api',
      postgres: pgStatus,
      redis: redisStatus,
      timestamp: new Date().toISOString(),
    })
  }

  app.get('/health', healthHandler)
  app.get('/api/health', healthHandler)

  if (mountRoutes) mountRoutes(app)

  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Route not found' } })
  })

  app.use(errorHandler)
  return app
}

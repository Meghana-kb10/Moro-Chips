import type { RequestHandler } from 'express'
import { redis } from '../db/redis.js'

interface RateLimiterOptions {
  keyPrefix: string
  windowSec: number
  maxRequests: number
}

/**
 * Lightweight Redis atomic INCR + EXPIRE sliding-bucket rate limiter suitable for horizontal scaling.
 */
export function createRedisRateLimiter(opts: RateLimiterOptions): RequestHandler {
  return async (req, res, next) => {
    // Allow internal integration test harnesses unless explicitly opting into rate-limit assertions
    if (process.env.VITEST && req.headers['x-enforce-rate-limit'] !== 'true') {
      return next()
    }

    const bucket = Math.floor(Date.now() / (opts.windowSec * 1000))
    const ip = req.ip || req.socket.remoteAddress || 'unknown'
    const key = `moro:rl:${opts.keyPrefix}:${ip}:${bucket}`

    try {
      const count = await redis.incr(key)
      if (count === 1) {
        await redis.expire(key, opts.windowSec + 1)
      }
      res.setHeader('X-RateLimit-Limit', String(opts.maxRequests))
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, opts.maxRequests - count)))

      if (count > opts.maxRequests) {
        return res.status(429).json({
          ok: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many requests, please retry shortly.',
          },
        })
      }
    } catch {
      // Fail-open if Redis is temporarily unavailable so checkout stays online
    }

    next()
  }
}

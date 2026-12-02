import { Redis } from 'ioredis'
import { env } from '../config/env.js'
import { logger } from '../utils/logger.js'

const globalForRedis = global as unknown as { redis: Redis }

export const redis =
  globalForRedis.redis ??
  new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 2,
    lazyConnect: false,
  })

redis.on('error', (err) => {
  logger.error({ err: err.message }, 'Redis connection error')
})

if (env.NODE_ENV !== 'production') globalForRedis.redis = redis

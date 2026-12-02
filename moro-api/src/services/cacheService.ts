import { createHash } from 'node:crypto'
import { redis } from '../db/redis.js'
import { logger } from '../utils/logger.js'

const inFlight = new Map<string, Promise<unknown>>()
const CATALOG_VER_KEY = 'moro:ver:catalog'

export async function getCatalogCacheVersion(): Promise<string> {
  try {
    const ver = await redis.get(CATALOG_VER_KEY)
    return ver || '1'
  } catch {
    return '1'
  }
}

export async function invalidateCatalogCache(): Promise<void> {
  try {
    await redis.incr(CATALOG_VER_KEY)
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'Failed to increment catalog cache version')
  }
}

export async function invalidateBatchCache(batchCode: string): Promise<void> {
  const clean = batchCode.trim().toUpperCase()
  try {
    await redis.del(`moro:cache:batch:${clean}`)
    await invalidateCatalogCache()
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'Failed to invalidate batch cache')
  }
}

export function hashCacheInput(input: unknown): string {
  return createHash('sha1').update(JSON.stringify(input)).digest('hex').slice(0, 16)
}

/**
 * Stampede-safe Redis read-through cache with single-flight promise coalescing.
 * Under N concurrent misses on the same key, exactly one DB loader executes.
 */
export async function getOrSetCached<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
): Promise<T> {
  try {
    const cached = await redis.get(key)
    if (cached !== null) {
      return JSON.parse(cached) as T
    }
  } catch {
    // Fall through to single-flight loader if Redis transiently errors
  }

  const existing = inFlight.get(key) as Promise<T> | undefined
  if (existing) {
    return existing
  }

  const promise = (async () => {
    try {
      const value = await loader()
      try {
        await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds)
      } catch {
        // Ignore Redis write error; caller still gets loaded data
      }
      return value
    } finally {
      inFlight.delete(key)
    }
  })()

  inFlight.set(key, promise)
  return promise
}

import { Redis } from 'ioredis'
import { env, isTest } from './env.js'
import { logger } from './logger.js'

let client: Redis | null = null
let redisHealthy = false

// Fallback em memória (TTL curto) quando REDIS_URL não está configurado em dev.
const memoryCache = new Map<string, { value: string; expiresAt: number }>()

if (env.REDIS_URL && !isTest) {
  client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    connectTimeout: 3000,
    retryStrategy(times) {
      if (times > 5) return null
      return Math.min(times * 300, 2000)
    },
  })

  client.on('ready', () => {
    redisHealthy = true
    logger.info('Redis conectado')
  })
  client.on('error', (error) => {
    redisHealthy = false
    logger.warn({ err: error.message }, 'Redis indisponível; usando fallback em memória')
  })
  client.on('close', () => {
    redisHealthy = false
  })
}

export function getRedisClient(): Redis | null {
  return client && redisHealthy ? client : null
}

export function getRawRedisClient(): Redis | null {
  return client
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const redis = getRedisClient()
  if (redis) {
    try {
      const raw = await redis.get(key)
      return raw ? (JSON.parse(raw) as T) : null
    } catch {
      // fallback abaixo
    }
  }

  const entry = memoryCache.get(key)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    memoryCache.delete(key)
    return null
  }
  return JSON.parse(entry.value) as T
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const serialized = JSON.stringify(value)
  const redis = getRedisClient()
  if (redis) {
    try {
      await redis.set(key, serialized, 'EX', ttlSeconds)
      return
    } catch {
      // fallback abaixo
    }
  }

  // Evita crescimento ilimitado em memória caso não haja Redis.
  if (memoryCache.size > 2000) memoryCache.clear()
  memoryCache.set(key, { value: serialized, expiresAt: Date.now() + ttlSeconds * 1000 })
}

export async function cacheDel(...keys: string[]): Promise<void> {
  if (keys.length === 0) return
  for (const key of keys) memoryCache.delete(key)

  const redis = getRedisClient()
  if (redis) {
    try {
      await redis.del(...keys)
    } catch {
      // ignora erro transitório
    }
  }
}

export async function cacheDelPrefix(prefix: string): Promise<void> {
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) memoryCache.delete(key)
  }

  const redis = getRedisClient()
  if (redis) {
    try {
      let cursor = '0'
      do {
        const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100)
        cursor = nextCursor
        if (keys.length > 0) await redis.del(...keys)
      } while (cursor !== '0')
    } catch {
      // ignora erro transitório
    }
  }
}

export async function closeRedis(): Promise<void> {
  if (!client) return
  try {
    await client.quit()
  } catch {
    client.disconnect()
  }
}

import { cacheDel, cacheDelPrefix } from '../config/redis.js'

export const sessionCacheKey = (sid: string) => `session:active:${sid}`
export const dashboardCacheKey = (userId: string, month: string) => `dash:${userId}:summary:${month}`
export const reportsCacheKey = (userId: string, months: number, endMonth: string) => `dash:${userId}:report:${months}:${endMonth}`

export async function invalidateSessionCache(sessionIds: string[]): Promise<void> {
  if (sessionIds.length === 0) return
  await cacheDel(...sessionIds.map(sessionCacheKey))
}

export async function invalidateUserFinanceCache(userId: string): Promise<void> {
  await cacheDelPrefix(`dash:${userId}:`)
}

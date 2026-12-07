import type { NextFunction, Request, Response } from 'express'
import type { Role } from '@prisma/client'
import { isTest } from '../config/env.js'
import { prisma } from '../config/prisma.js'
import { cacheGet, cacheSet } from '../config/redis.js'
import { sessionCacheKey } from '../shared/cache-keys.js'
import { AppError } from '../shared/errors.js'
import { verifyAccessToken } from '../modules/auth/token.service.js'

type CachedSession = { userId: string; expiresAt: string }

/**
 * Exige `Authorization: Bearer <access token>` e valida se a sessão ainda está ativa.
 * Usa cache em Redis/memória (TTL 120s, invalidado imediatamente no logout/revogação)
 * para evitar ir ao PostgreSQL em cada requisição.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) throw AppError.unauthorized()
  const token = header.slice('Bearer '.length).trim()
  if (!token) throw AppError.unauthorized()

  const payload = verifyAccessToken(token)
  const key = sessionCacheKey(payload.sid)

  const cached = isTest ? null : await cacheGet<CachedSession>(key)
  if (cached) {
    if (cached.userId !== payload.sub || new Date(cached.expiresAt) <= new Date()) {
      throw AppError.unauthorized('Sua sessão foi encerrada. Faça login novamente.')
    }
  } else {
    const session = await prisma.session.findUnique({
      where: { id: payload.sid },
      select: { userId: true, revokedAt: true, expiresAt: true },
    })
    if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= new Date()) {
      throw AppError.unauthorized('Sua sessão foi encerrada. Faça login novamente.')
    }
    if (!isTest) {
      const remainingSeconds = Math.max(1, Math.min(120, Math.floor((session.expiresAt.getTime() - Date.now()) / 1000)))
      await cacheSet(key, { userId: session.userId, expiresAt: session.expiresAt.toISOString() }, remainingSeconds)
    }
  }

  req.user = { id: payload.sub, email: payload.email, role: payload.role, sessionId: payload.sid }
  req.log = req.log?.child({ userId: payload.sub })
  next()
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw AppError.unauthorized()
    if (!roles.includes(req.user.role)) throw AppError.forbidden()
    next()
  }
}

/** Retorna o id do usuário autenticado (usar apenas após `authenticate`). */
export function userId(req: Request): string {
  if (!req.user) throw AppError.unauthorized()
  return req.user.id
}

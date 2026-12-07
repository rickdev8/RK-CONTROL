import { createHash, randomBytes, randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import type { Role } from '@prisma/client'
import { env } from '../../config/env.js'
import { AppError } from '../../shared/errors.js'

export type AccessTokenPayload = { sub: string; email: string; role: Role; sid: string }

const ALGORITHM = 'HS256' as const

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign({ email: payload.email, role: payload.role, sid: payload.sid }, env.JWT_ACCESS_SECRET, {
    algorithm: ALGORITHM,
    subject: payload.sub,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'],
    jwtid: randomUUID(),
  })
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: [ALGORITHM], // impede ataques de "alg: none" / troca de algoritmo
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    })
    if (typeof decoded === 'string' || !decoded.sub || !decoded.sid) throw new Error('payload inválido')
    return { sub: decoded.sub, email: String(decoded.email), role: decoded.role as Role, sid: String(decoded.sid) }
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Sua sessão expirou. Faça login novamente.')
    }
    throw AppError.unauthorized('Token de acesso inválido.')
  }
}

/** Duração do access token em segundos (para informar o cliente). */
export function accessTokenTtlSeconds(): number {
  const match = env.JWT_ACCESS_TTL.match(/^(\d+)([smhd])$/)
  if (!match) return 900
  const units = { s: 1, m: 60, h: 3600, d: 86400 } as const
  return Number(match[1]) * units[match[2] as keyof typeof units]
}

/** Token opaco aleatório (refresh, reset de senha, verificação de e-mail). */
export function generateOpaqueToken(): string {
  return randomBytes(48).toString('base64url')
}

/** Apenas o hash SHA-256 é persistido; vazamento do banco não expõe tokens válidos. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

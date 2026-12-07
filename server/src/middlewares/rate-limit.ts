import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit'
import { RedisStore, type RedisReply } from 'rate-limit-redis'
import type { Request, Response } from 'express'
import { isTest } from '../config/env.js'
import { getRawRedisClient } from '../config/redis.js'

function buildStore(prefix: string) {
  const redis = getRawRedisClient()
  if (!redis) return undefined
  return new RedisStore({
    prefix,
    sendCommand: (...args: string[]) => redis.call(args[0]!, ...args.slice(1)) as Promise<RedisReply>,
  })
}

function createLimiter(prefix: string, options: Partial<Options>) {
  return rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    passOnStoreError: true,
    store: buildStore(prefix),
    skip: () => isTest,
    handler: (req: Request, res: Response) => {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Muitas requisições. Aguarde um pouco e tente novamente.', requestId: String(req.id ?? '') },
      })
    },
    ...options,
  })
}

/** Limite geral da API (por IP). */
export const globalLimiter = createLimiter('rl:global:', { windowMs: 15 * 60 * 1000, limit: 600 })

/** Rotas de autenticação: proteção contra força bruta e credential stuffing. */
export const authLimiter = createLimiter('rl:auth:', { windowMs: 15 * 60 * 1000, limit: 20, skipSuccessfulRequests: true })

/** Cadastro: limita também cadastros bem-sucedidos para evitar abuso de criação de contas. */
export const registerLimiter = createLimiter('rl:reg:', { windowMs: 60 * 60 * 1000, limit: 10 })

/** Fluxos que disparam e-mail (recuperação de senha, verificação). */
export const emailLimiter = createLimiter('rl:email:', { windowMs: 60 * 60 * 1000, limit: 5 })

/** Operações caras (interpretação com IA, exportações), por usuário autenticado. */
export const expensiveLimiter = createLimiter('rl:exp:', {
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req: Request) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip ?? '0.0.0.0')),
})

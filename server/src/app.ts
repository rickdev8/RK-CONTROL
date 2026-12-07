import { randomUUID } from 'node:crypto'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { pinoHttp } from 'pino-http'
import { env, isTest } from './config/env.js'
import { logger } from './config/logger.js'
import { prisma } from './config/prisma.js'
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js'
import { globalLimiter } from './middlewares/rate-limit.js'
import { accountsRouter } from './modules/accounts/accounts.routes.js'
import { authRouter } from './modules/auth/auth.routes.js'
import { budgetsRouter } from './modules/budgets/budgets.routes.js'
import { categoriesRouter } from './modules/categories/categories.routes.js'
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js'
import { goalsRouter } from './modules/goals/goals.routes.js'
import { insightsRouter } from './modules/insights/insights.routes.js'
import { notificationsRouter } from './modules/notifications/notifications.routes.js'
import { smartEntryRouter } from './modules/smart-entry/smart-entry.routes.js'
import { transactionsRouter } from './modules/transactions/transactions.routes.js'
import { usersRouter } from './modules/users/users.routes.js'
import { AppError } from './shared/errors.js'

export function createApp() {
  const app = express()

  if (env.TRUST_PROXY > 0) {
    app.set('trust proxy', env.TRUST_PROXY)
  }
  app.disable('x-powered-by')

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  )

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true)
        if (env.CORS_ORIGINS.includes(origin)) return callback(null, true)
        return callback(new AppError(403, 'FORBIDDEN', 'Origem não permitida pelo CORS.'))
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      maxAge: 600,
    }),
  )

  app.use(compression())
  app.use(cookieParser())
  app.use(express.json({ limit: '100kb' }))

  app.use((req, res, next) => {
    const incomingId = req.get('x-request-id')
    const id = incomingId && /^[a-zA-Z0-9_-]{1,64}$/.test(incomingId) ? incomingId : randomUUID()
    req.id = id
    res.setHeader('X-Request-Id', id)
    next()
  })

  if (!isTest) {
    app.use(
      pinoHttp({
        logger,
        genReqId: (req) => String(req.id),
        autoLogging: { ignore: (req) => req.url === '/health' },
      }),
    )
  }

  app.use(globalLimiter)

  // Liveness: processo está de pé.
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', uptime: Math.round(process.uptime()) })
  })

  // Readiness: conexão com PostgreSQL/Supabase está saudável.
  app.get('/ready', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`
    res.json({ status: 'ready', database: 'ok' })
  })

  const api = express.Router()
  api.use('/auth', authRouter)
  api.use('/users', usersRouter)
  api.use('/accounts', accountsRouter)
  api.use('/categories', categoriesRouter)
  api.use('/transactions', transactionsRouter)
  api.use('/budgets', budgetsRouter)
  api.use('/goals', goalsRouter)
  api.use('/insights', insightsRouter)
  api.use('/notifications', notificationsRouter)
  api.use('/smart-entry', smartEntryRouter)
  api.use('/', dashboardRouter)

  app.use('/api/v1', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Pragma', 'no-cache')
    next()
  }, api)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

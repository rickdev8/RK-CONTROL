import { PrismaClient } from '@prisma/client'
import { isProduction } from './env.js'
import { logger } from './logger.js'

// Singleton: evita múltiplos pools de conexão (importante com o pooler do Supabase
// e com o hot-reload do `tsx watch`).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

function createPrismaClient() {
  const client = new PrismaClient({
    log: [
      { emit: 'event', level: 'warn' },
      { emit: 'event', level: 'error' },
    ],
  })
  client.$on('warn', (event) => logger.warn({ prisma: event }, 'prisma warning'))
  client.$on('error', (event) => logger.error({ prisma: event }, 'prisma error'))
  return client
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient()

if (!isProduction) globalForPrisma.prisma = prisma

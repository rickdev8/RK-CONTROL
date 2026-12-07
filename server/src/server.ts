import { createApp } from './app.js'
import { env } from './config/env.js'
import { logger } from './config/logger.js'
import { prisma } from './config/prisma.js'
import { closeRedis } from './config/redis.js'

const app = createApp()

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'RK control API iniciada')
})

let shuttingDown = false
async function shutdown(signal: string) {
  if (shuttingDown) return
  shuttingDown = true
  logger.info({ signal }, 'encerrando servidor...')

  server.close(async (err) => {
    if (err) logger.error({ err }, 'erro ao fechar servidor HTTP')
    try {
      await Promise.all([prisma.$disconnect(), closeRedis()])
      logger.info('conexões com banco e Redis encerradas')
      process.exit(err ? 1 : 0)
    } catch (disconnectError) {
      logger.error({ err: disconnectError }, 'erro ao desconectar Prisma')
      process.exit(1)
    }
  })

  // Garante encerramento caso conexões fiquem presas.
  setTimeout(() => {
    logger.error('tempo limite de shutdown atingido, forçando saída')
    process.exit(1)
  }, 10_000).unref()
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('unhandledRejection', (reason) => logger.error({ err: reason }, 'unhandledRejection'))
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'uncaughtException')
  process.exit(1)
})

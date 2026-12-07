import type { Prisma } from '@prisma/client'
import { prisma } from '../config/prisma.js'
import { logger } from '../config/logger.js'

type AuditInput = {
  userId?: string | null
  action: string
  ip?: string
  userAgent?: string
  metadata?: Prisma.InputJsonValue
}

/**
 * Registra eventos sensíveis na trilha de auditoria.
 * Não propaga falha de log para não derrubar o fluxo principal, mas registra erro.
 */
export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        ip: input.ip?.slice(0, 64),
        userAgent: input.userAgent?.slice(0, 512),
        metadata: input.metadata,
      },
    })
  } catch (error) {
    logger.error({ err: error, action: input.action }, 'falha ao gravar audit log')
  }
}

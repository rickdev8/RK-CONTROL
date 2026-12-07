import type { NextFunction, Request, Response } from 'express'
import { Prisma } from '@prisma/client'
import { ZodError } from 'zod'
import { isProduction } from '../config/env.js'
import { logger } from '../config/logger.js'
import { AppError } from '../shared/errors.js'

type ErrorBody = { error: { code: string; message: string; details?: unknown; requestId?: string } }

function send(res: Response, req: Request, status: number, code: string, message: string, details?: unknown) {
  const body: ErrorBody = { error: { code, message, requestId: String(req.id ?? '') } }
  if (details !== undefined) body.error.details = details
  res.status(status).json(body)
}

export function notFoundHandler(req: Request, res: Response) {
  send(res, req, 404, 'NOT_FOUND', `Rota ${req.method} ${req.path} não encontrada.`)
}

// Express 5 encaminha automaticamente rejeições de handlers async para cá.
export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction) {
  if (res.headersSent) {
    req.log?.error({ err: error }, 'erro após envio dos headers')
    return
  }

  if (error instanceof AppError) {
    if (error.statusCode >= 500) req.log?.error({ err: error }, error.message)
    return send(res, req, error.statusCode, error.code, error.message, error.details)
  }

  if (error instanceof ZodError) {
    return send(
      res,
      req,
      422,
      'VALIDATION_ERROR',
      'Alguns campos estão inválidos.',
      error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
    )
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002':
        return send(res, req, 409, 'CONFLICT', 'Já existe um registro com esses dados.')
      case 'P2025':
        return send(res, req, 404, 'NOT_FOUND', 'Registro não encontrado.')
      case 'P2003':
        return send(res, req, 409, 'CONFLICT', 'Este registro está vinculado a outros dados.')
      case 'P1001':
      case 'P1002':
      case 'P1008':
      case 'P1017':
      case 'P2024':
        req.log?.error({ err: error }, 'banco de dados ou pooler indisponível')
        return send(res, req, 503, 'SERVICE_UNAVAILABLE', 'Serviço temporariamente indisponível. Tente novamente em instantes.')
    }
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    req.log?.error({ err: error }, 'banco de dados indisponível')
    return send(res, req, 503, 'SERVICE_UNAVAILABLE', 'Serviço temporariamente indisponível. Tente novamente em instantes.')
  }

  // Erros do body-parser (JSON malformado / payload grande)
  const httpError = error as { type?: string; status?: number }
  if (httpError?.type === 'entity.parse.failed') {
    return send(res, req, 400, 'BAD_REQUEST', 'JSON inválido no corpo da requisição.')
  }
  if (httpError?.type === 'entity.too.large') {
    return send(res, req, 413, 'PAYLOAD_TOO_LARGE', 'Corpo da requisição muito grande.')
  }

  // Erro inesperado: loga tudo, devolve mensagem genérica.
  ;(req.log ?? logger).error({ err: error }, 'erro inesperado')
  return send(
    res,
    req,
    500,
    'INTERNAL_ERROR',
    'Ocorreu um erro inesperado. Tente novamente.',
    isProduction ? undefined : { message: (error as Error)?.message },
  )
}

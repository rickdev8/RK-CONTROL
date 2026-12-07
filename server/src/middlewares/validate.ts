import type { NextFunction, Request, Response } from 'express'
import type { ZodTypeAny, z } from 'zod'

type Schemas = { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny }

declare module 'express-serve-static-core' {
  interface Request {
    /** Dados já validados e transformados pelo Zod. */
    valid: { body?: unknown; query?: unknown; params?: unknown }
  }
}

/**
 * Valida body/query/params com Zod. Os dados validados ficam em `req.valid`
 * (no Express 5 `req.query` é somente leitura). Erros viram 422 no error handler.
 */
export function validate(schemas: Schemas) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.valid = {
      body: schemas.body ? schemas.body.parse(req.body ?? {}) : undefined,
      query: schemas.query ? schemas.query.parse(req.query) : undefined,
      params: schemas.params ? schemas.params.parse(req.params) : undefined,
    }
    next()
  }
}

/** Helpers tipados para ler os dados validados dentro do handler. */
export const body = <S extends ZodTypeAny>(req: Request, _schema: S) => req.valid.body as z.output<S>
export const query = <S extends ZodTypeAny>(req: Request, _schema: S) => req.valid.query as z.output<S>
export const params = <S extends ZodTypeAny>(req: Request, _schema: S) => req.valid.params as z.output<S>

import { Router, type Request, type Response } from 'express'
import { authenticate, userId } from '../../middlewares/auth.js'
import { expensiveLimiter } from '../../middlewares/rate-limit.js'
import { body, params, query, validate } from '../../middlewares/validate.js'
import { idParamsSchema } from '../../shared/schemas.js'
import { createTransactionSchema, listTransactionsQuerySchema, updateTransactionSchema } from './transactions.schema.js'
import * as transactionsService from './transactions.service.js'

async function list(req: Request, res: Response) {
  const q = query(req, listTransactionsQuerySchema)
  res.json({ data: await transactionsService.listTransactions(userId(req), q) })
}

async function exportCsv(req: Request, res: Response) {
  const q = query(req, listTransactionsQuerySchema)
  const csv = await transactionsService.exportTransactionsCsv(userId(req), q)
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="rk-control-transacoes.csv"')
  res.send(csv)
}

async function create(req: Request, res: Response) {
  res.status(201).json({ data: await transactionsService.createTransaction(userId(req), body(req, createTransactionSchema)) })
}

async function update(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  res.json({ data: await transactionsService.updateTransaction(userId(req), id, body(req, updateTransactionSchema)) })
}

async function remove(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  await transactionsService.deleteTransaction(userId(req), id)
  res.status(204).send()
}

export const transactionsRouter = Router()
transactionsRouter.use(authenticate)
transactionsRouter.get('/', validate({ query: listTransactionsQuerySchema }), list)
transactionsRouter.get('/export', expensiveLimiter, validate({ query: listTransactionsQuerySchema }), exportCsv)
transactionsRouter.post('/', validate({ body: createTransactionSchema }), create)
transactionsRouter.patch('/:id', validate({ params: idParamsSchema, body: updateTransactionSchema }), update)
transactionsRouter.delete('/:id', validate({ params: idParamsSchema }), remove)

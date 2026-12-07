import { Router, type Request, type Response } from 'express'
import { authenticate, userId } from '../../middlewares/auth.js'
import { body, params, query, validate } from '../../middlewares/validate.js'
import { idParamsSchema } from '../../shared/schemas.js'
import { listBudgetsQuerySchema, updateBudgetSchema, upsertBudgetSchema } from './budgets.schema.js'
import * as budgetsService from './budgets.service.js'

async function list(req: Request, res: Response) {
  const { month } = query(req, listBudgetsQuerySchema)
  res.json({ data: await budgetsService.listBudgets(userId(req), month) })
}

async function upsert(req: Request, res: Response) {
  res.status(201).json({ data: await budgetsService.upsertBudget(userId(req), body(req, upsertBudgetSchema)) })
}

async function update(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  res.json({ data: await budgetsService.updateBudget(userId(req), id, body(req, updateBudgetSchema)) })
}

async function remove(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  await budgetsService.deleteBudget(userId(req), id)
  res.status(204).send()
}

export const budgetsRouter = Router()
budgetsRouter.use(authenticate)
budgetsRouter.get('/', validate({ query: listBudgetsQuerySchema }), list)
budgetsRouter.post('/', validate({ body: upsertBudgetSchema }), upsert)
budgetsRouter.patch('/:id', validate({ params: idParamsSchema, body: updateBudgetSchema }), update)
budgetsRouter.delete('/:id', validate({ params: idParamsSchema }), remove)

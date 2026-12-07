import { Router, type Request, type Response } from 'express'
import { authenticate, userId } from '../../middlewares/auth.js'
import { body, params, validate } from '../../middlewares/validate.js'
import { idParamsSchema } from '../../shared/schemas.js'
import { contributeGoalSchema, createGoalSchema, updateGoalSchema } from './goals.schema.js'
import * as goalsService from './goals.service.js'

async function list(req: Request, res: Response) {
  res.json({ data: await goalsService.listGoals(userId(req)) })
}

async function create(req: Request, res: Response) {
  res.status(201).json({ data: await goalsService.createGoal(userId(req), body(req, createGoalSchema)) })
}

async function update(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  res.json({ data: await goalsService.updateGoal(userId(req), id, body(req, updateGoalSchema)) })
}

async function contribute(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  res.status(201).json({ data: await goalsService.contributeToGoal(userId(req), id, body(req, contributeGoalSchema)) })
}

async function remove(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  await goalsService.deleteGoal(userId(req), id)
  res.status(204).send()
}

export const goalsRouter = Router()
goalsRouter.use(authenticate)
goalsRouter.get('/', list)
goalsRouter.post('/', validate({ body: createGoalSchema }), create)
goalsRouter.patch('/:id', validate({ params: idParamsSchema, body: updateGoalSchema }), update)
goalsRouter.post('/:id/contributions', validate({ params: idParamsSchema, body: contributeGoalSchema }), contribute)
goalsRouter.delete('/:id', validate({ params: idParamsSchema }), remove)

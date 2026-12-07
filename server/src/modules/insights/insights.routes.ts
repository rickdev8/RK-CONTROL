import { Router, type Request, type Response } from 'express'
import { authenticate, userId } from '../../middlewares/auth.js'
import { expensiveLimiter } from '../../middlewares/rate-limit.js'
import { body, params, validate } from '../../middlewares/validate.js'
import { idParamsSchema } from '../../shared/schemas.js'
import { askFinancialQuestion, askQuestionSchema, feedbackSchema, getInsights, submitInsightFeedback } from './insights.service.js'

async function list(req: Request, res: Response) {
  res.json({ data: await getInsights(userId(req), false) })
}

async function refresh(req: Request, res: Response) {
  res.json({ data: await getInsights(userId(req), true) })
}

async function feedback(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  const { feedback: value } = body(req, feedbackSchema)
  await submitInsightFeedback(userId(req), id, value)
  res.status(204).send()
}

async function ask(req: Request, res: Response) {
  const { question } = body(req, askQuestionSchema)
  res.json({ data: await askFinancialQuestion(userId(req), question) })
}

export const insightsRouter = Router()
insightsRouter.use(authenticate)
insightsRouter.get('/', list)
insightsRouter.post('/refresh', expensiveLimiter, refresh)
insightsRouter.post('/:id/feedback', validate({ params: idParamsSchema, body: feedbackSchema }), feedback)
insightsRouter.post('/ask', expensiveLimiter, validate({ body: askQuestionSchema }), ask)

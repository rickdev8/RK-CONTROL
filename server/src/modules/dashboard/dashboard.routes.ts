import { Router, type Request, type Response } from 'express'
import { authenticate, userId } from '../../middlewares/auth.js'
import { query, validate } from '../../middlewares/validate.js'
import { dashboardQuerySchema, getDashboard, getMonthlyReport, reportsQuerySchema } from './dashboard.service.js'

async function dashboard(req: Request, res: Response) {
  const { month } = query(req, dashboardQuerySchema)
  res.json({ data: await getDashboard(userId(req), month) })
}

async function reports(req: Request, res: Response) {
  const { months, endMonth } = query(req, reportsQuerySchema)
  res.json({ data: await getMonthlyReport(userId(req), months, endMonth) })
}

export const dashboardRouter = Router()
dashboardRouter.use(authenticate)
dashboardRouter.get('/dashboard', validate({ query: dashboardQuerySchema }), dashboard)
dashboardRouter.get('/reports', validate({ query: reportsQuerySchema }), reports)

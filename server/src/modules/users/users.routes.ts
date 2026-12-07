import { Router, type Request, type Response } from 'express'
import { authenticate, userId } from '../../middlewares/auth.js'
import { authLimiter } from '../../middlewares/rate-limit.js'
import { body, validate } from '../../middlewares/validate.js'
import { clearRefreshCookie } from '../auth/auth.controller.js'
import { deleteAccountSchema, updatePreferencesSchema, updateProfileSchema } from './users.schema.js'
import * as usersService from './users.service.js'

async function getMe(req: Request, res: Response) {
  res.json({ data: await usersService.getMe(userId(req)) })
}

async function updateProfile(req: Request, res: Response) {
  res.json({ data: await usersService.updateProfile(userId(req), body(req, updateProfileSchema)) })
}

async function updatePreferences(req: Request, res: Response) {
  res.json({ data: await usersService.updatePreferences(userId(req), body(req, updatePreferencesSchema)) })
}

async function deleteAccount(req: Request, res: Response) {
  const { password } = body(req, deleteAccountSchema)
  await usersService.deleteAccount(userId(req), password, { ip: req.ip, userAgent: req.get('user-agent') })
  clearRefreshCookie(res)
  res.status(204).send()
}

export const usersRouter = Router()
usersRouter.use(authenticate)
usersRouter.get('/me', getMe)
usersRouter.patch('/me', validate({ body: updateProfileSchema }), updateProfile)
usersRouter.patch('/me/preferences', validate({ body: updatePreferencesSchema }), updatePreferences)
usersRouter.delete('/me', authLimiter, validate({ body: deleteAccountSchema }), deleteAccount)

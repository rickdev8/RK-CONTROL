import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.js'
import { authLimiter, emailLimiter, registerLimiter } from '../../middlewares/rate-limit.js'
import { validate } from '../../middlewares/validate.js'
import * as controller from './auth.controller.js'
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  sessionParamsSchema,
} from './auth.schema.js'

export const authRouter = Router()

authRouter.post('/register', registerLimiter, validate({ body: registerSchema }), controller.register)
authRouter.post('/login', authLimiter, validate({ body: loginSchema }), controller.login)
authRouter.post('/refresh', authLimiter, controller.refresh)
authRouter.post('/logout', controller.logout)
authRouter.post('/forgot-password', emailLimiter, validate({ body: forgotPasswordSchema }), controller.forgotPassword)
authRouter.post('/reset-password', authLimiter, validate({ body: resetPasswordSchema }), controller.resetPassword)

authRouter.post('/logout-all', authenticate, controller.logoutAll)
authRouter.post('/change-password', authenticate, authLimiter, validate({ body: changePasswordSchema }), controller.changePassword)
authRouter.get('/sessions', authenticate, controller.listSessions)
authRouter.delete('/sessions/:id', authenticate, validate({ params: sessionParamsSchema }), controller.revokeSession)

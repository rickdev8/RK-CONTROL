import type { CookieOptions, Request, Response } from 'express'
import { env } from '../../config/env.js'
import { userId } from '../../middlewares/auth.js'
import { body, params } from '../../middlewares/validate.js'
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  sessionParamsSchema,
} from './auth.schema.js'
import * as authService from './auth.service.js'

const REFRESH_COOKIE_NAME = 'rk_refresh_token'

function refreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  }
}

export function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE_NAME, token, refreshCookieOptions())
}

export function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE_NAME, { ...refreshCookieOptions(), maxAge: undefined })
}

function requestContext(req: Request): authService.RequestContext {
  return { ip: req.ip, userAgent: req.get('user-agent') }
}

export async function register(req: Request, res: Response) {
  const result = await authService.register(body(req, registerSchema), requestContext(req))
  setRefreshCookie(res, result.refreshToken)
  res.status(201).json({
    data: { user: result.user, accessToken: result.accessToken, expiresIn: result.expiresIn },
  })
}

export async function login(req: Request, res: Response) {
  const result = await authService.login(body(req, loginSchema), requestContext(req))
  setRefreshCookie(res, result.refreshToken)
  res.json({
    data: { user: result.user, accessToken: result.accessToken, expiresIn: result.expiresIn },
  })
}

export async function refresh(req: Request, res: Response) {
  const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined
  const result = await authService.refreshSession(cookieToken ?? '', requestContext(req))
  setRefreshCookie(res, result.refreshToken)
  res.json({
    data: { user: result.user, accessToken: result.accessToken, expiresIn: result.expiresIn },
  })
}

export async function logout(req: Request, res: Response) {
  const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined
  await authService.logout(cookieToken, requestContext(req))
  clearRefreshCookie(res)
  res.status(204).send()
}

export async function logoutAll(req: Request, res: Response) {
  await authService.logoutAll(userId(req), requestContext(req))
  clearRefreshCookie(res)
  res.status(204).send()
}

export async function listSessions(req: Request, res: Response) {
  const sessions = await authService.listSessions(userId(req), req.user!.sessionId)
  res.json({ data: sessions })
}

export async function revokeSession(req: Request, res: Response) {
  const { id } = params(req, sessionParamsSchema)
  await authService.revokeSession(userId(req), id, requestContext(req))
  res.status(204).send()
}

export async function forgotPassword(req: Request, res: Response) {
  const { email } = body(req, forgotPasswordSchema)
  await authService.requestPasswordReset(email, requestContext(req))
  res.json({
    data: { message: 'Se este e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.' },
  })
}

export async function resetPassword(req: Request, res: Response) {
  await authService.resetPassword(body(req, resetPasswordSchema), requestContext(req))
  clearRefreshCookie(res)
  res.json({ data: { message: 'Senha redefinida com sucesso. Entre com a nova senha.' } })
}

export async function changePassword(req: Request, res: Response) {
  await authService.changePassword(userId(req), body(req, changePasswordSchema), requestContext(req))
  clearRefreshCookie(res)
  res.json({ data: { message: 'Senha atualizada. Faça login novamente.' } })
}

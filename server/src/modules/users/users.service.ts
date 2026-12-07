import { prisma } from '../../config/prisma.js'
import { recordAudit } from '../../shared/audit.js'
import { invalidateSessionCache, invalidateUserFinanceCache } from '../../shared/cache-keys.js'
import { AppError } from '../../shared/errors.js'
import { toAuthUserView } from '../auth/auth.service.js'
import { verifyPassword } from '../auth/password.js'
import type { UpdatePreferencesDto, UpdateProfileDto } from './users.schema.js'

export async function getMe(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) throw AppError.notFound('Usuário')
  return toAuthUserView(user)
}

export async function updateProfile(userId: string, dto: UpdateProfileDto) {
  const user = await prisma.user.update({ where: { id: userId }, data: dto })
  return toAuthUserView(user)
}

export async function updatePreferences(userId: string, dto: UpdatePreferencesDto) {
  const user = await prisma.user.update({ where: { id: userId }, data: dto })
  return toAuthUserView(user)
}

export async function deleteAccount(userId: string, password: string, ctx: { ip?: string; userAgent?: string }) {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) throw AppError.notFound('Usuário')

  const valid = await verifyPassword(user.passwordHash, password)
  if (!valid) throw new AppError(401, 'INVALID_CREDENTIALS', 'Senha incorreta.')

  const activeSessions = await prisma.session.findMany({ where: { userId, revokedAt: null }, select: { id: true } })
  await recordAudit({ userId, action: 'user.deleted', ip: ctx.ip, userAgent: ctx.userAgent })
  await prisma.user.delete({ where: { id: userId } })
  await Promise.all([
    invalidateSessionCache(activeSessions.map((s) => s.id)),
    invalidateUserFinanceCache(userId),
  ])
}

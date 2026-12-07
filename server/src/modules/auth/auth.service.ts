import { randomUUID } from 'node:crypto'
import { AccountType, TokenType, TransactionKind, type Prisma, type User } from '@prisma/client'
import { env } from '../../config/env.js'
import { prisma } from '../../config/prisma.js'
import { recordAudit } from '../../shared/audit.js'
import { invalidateSessionCache } from '../../shared/cache-keys.js'
import { sendPasswordResetEmail } from '../../shared/email.js'
import { AppError } from '../../shared/errors.js'
import type { ChangePasswordDto, LoginDto, RegisterDto, ResetPasswordDto } from './auth.schema.js'
import { getDummyHash, hashPassword, needsRehash, verifyPassword } from './password.js'
import { accessTokenTtlSeconds, generateOpaqueToken, hashToken, signAccessToken } from './token.service.js'

export type RequestContext = { ip?: string; userAgent?: string }

export type AuthUserView = {
  id: string
  email: string
  name: string
  avatarUrl: string | null
  role: User['role']
  theme: User['theme']
  budgetAlerts: boolean
  weeklySummary: boolean
  currency: string
  locale: string
  emailVerified: boolean
  createdAt: Date
}

export type AuthResult = {
  user: AuthUserView
  accessToken: string
  expiresIn: number
  refreshToken: string
}

const DEFAULT_ACCOUNTS: Array<{ name: string; type: AccountType }> = [
  { name: 'Conta principal', type: AccountType.CHECKING },
  { name: 'Cartão de crédito', type: AccountType.CREDIT_CARD },
  { name: 'Carteira', type: AccountType.CASH },
]

const DEFAULT_CATEGORIES: Array<{ name: string; kind: TransactionKind; color: string; icon: string }> = [
  { name: 'Moradia', kind: TransactionKind.EXPENSE, color: '#5975A5', icon: '⌂' },
  { name: 'Mercado', kind: TransactionKind.EXPENSE, color: '#C27B36', icon: '◉' },
  { name: 'Alimentação', kind: TransactionKind.EXPENSE, color: '#D59A45', icon: '♨' },
  { name: 'Transporte', kind: TransactionKind.EXPENSE, color: '#68766E', icon: '⌖' },
  { name: 'Assinaturas', kind: TransactionKind.EXPENSE, color: '#8171A5', icon: '♫' },
  { name: 'Saúde', kind: TransactionKind.EXPENSE, color: '#C16E66', icon: '+' },
  { name: 'Casa', kind: TransactionKind.EXPENSE, color: '#5975A5', icon: '⌂' },
  { name: 'Salário', kind: TransactionKind.INCOME, color: '#167A68', icon: '↑' },
  { name: 'Pix', kind: TransactionKind.INCOME, color: '#347D72', icon: '↗' },
  { name: 'Renda extra', kind: TransactionKind.INCOME, color: '#4B856A', icon: '↗' },
  { name: 'Reembolso', kind: TransactionKind.INCOME, color: '#5975A5', icon: '↺' },
]

export function toAuthUserView(user: User): AuthUserView {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl ?? null,
    role: user.role,
    theme: user.theme,
    budgetAlerts: user.budgetAlerts,
    weeklySummary: user.weeklySummary,
    currency: user.currency,
    locale: user.locale,
    emailVerified: Boolean(user.emailVerifiedAt),
    createdAt: user.createdAt,
  }
}

function refreshExpiresAt(now = new Date()): Date {
  return new Date(now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000)
}

async function createSessionWithTokens(
  tx: Prisma.TransactionClient,
  user: User,
  ctx: RequestContext,
  familyId = randomUUID(),
) {
  const refreshToken = generateOpaqueToken()
  const session = await tx.session.create({
    data: {
      userId: user.id,
      familyId,
      tokenHash: hashToken(refreshToken),
      ip: ctx.ip?.slice(0, 64),
      userAgent: ctx.userAgent?.slice(0, 512),
      expiresAt: refreshExpiresAt(),
      lastUsedAt: new Date(),
    },
  })

  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    sid: session.id,
  })

  return {
    user: toAuthUserView(user),
    accessToken,
    expiresIn: accessTokenTtlSeconds(),
    refreshToken,
  }
}

export async function register(dto: RegisterDto, ctx: RequestContext): Promise<AuthResult> {
  const existing = await prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } })
  if (existing) {
    throw AppError.conflict('Já existe uma conta cadastrada com este e-mail.')
  }

  const passwordHash = await hashPassword(dto.password)

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        passwordHash,
        accounts: { create: DEFAULT_ACCOUNTS },
        categories: { create: DEFAULT_CATEGORIES },
      },
    })
    return createSessionWithTokens(tx, user, ctx)
  })

  await recordAudit({ userId: result.user.id, action: 'auth.register', ip: ctx.ip, userAgent: ctx.userAgent })
  return result
}

export async function login(dto: LoginDto, ctx: RequestContext): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { email: dto.email } })

  if (!user) {
    // Equaliza o tempo de resposta para evitar enumeração de e-mails por timing.
    await verifyPassword(await getDummyHash(), dto.password)
    await recordAudit({ action: 'auth.login_failed', ip: ctx.ip, userAgent: ctx.userAgent, metadata: { reason: 'not_found' } })
    throw new AppError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha incorretos.')
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    // Equaliza tempo e resposta para não revelar existência ou estado de bloqueio da conta.
    await verifyPassword(await getDummyHash(), dto.password)
    await recordAudit({ userId: user.id, action: 'auth.login_blocked', ip: ctx.ip, userAgent: ctx.userAgent })
    throw new AppError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha incorretos.')
  }

  const valid = await verifyPassword(user.passwordHash, dto.password)
  if (!valid) {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: { increment: 1 } },
      select: { failedLoginAttempts: true },
    })
    const shouldLock = updated.failedLoginAttempts >= env.MAX_FAILED_LOGINS
    if (shouldLock) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: new Date(Date.now() + env.LOCKOUT_MINUTES * 60 * 1000),
        },
      })
    }
    await recordAudit({
      userId: user.id,
      action: shouldLock ? 'auth.account_locked' : 'auth.login_failed',
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { attempts: updated.failedLoginAttempts },
    })
    throw new AppError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha incorretos.')
  }

  const rehashedPassword = needsRehash(user.passwordHash) ? await hashPassword(dto.password) : undefined

  const result = await prisma.$transaction(async (tx) => {
    const updatedUser = await tx.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        ...(rehashedPassword ? { passwordHash: rehashedPassword } : {}),
      },
    })
    return createSessionWithTokens(tx, updatedUser, ctx)
  })

  await recordAudit({ userId: user.id, action: 'auth.login', ip: ctx.ip, userAgent: ctx.userAgent })
  return result
}

/**
 * Rotaciona o refresh token.
 * Se um refresh token já revogado/usado for reapresentado (possível roubo de cookie),
 * toda a família de sessões é imediatamente revogada.
 */
export async function refreshSession(refreshToken: string, ctx: RequestContext): Promise<AuthResult> {
  if (!refreshToken) {
    throw AppError.unauthorized('Sessão inválida. Faça login novamente.')
  }
  const tokenHash = hashToken(refreshToken)
  const existing = await prisma.session.findUnique({ where: { tokenHash }, include: { user: true } })

  if (!existing) {
    throw AppError.unauthorized('Sessão inválida. Faça login novamente.')
  }

  if (existing.revokedAt) {
    // Reutilização de token já rotacionado -> revoga toda a família por segurança.
    await prisma.session.updateMany({
      where: { familyId: existing.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    await recordAudit({
      userId: existing.userId,
      action: 'auth.refresh_reuse_detected',
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      metadata: { familyId: existing.familyId, sessionId: existing.id },
    })
    throw AppError.unauthorized('Sessão encerrada por segurança. Faça login novamente.')
  }

  if (existing.expiresAt <= new Date()) {
    throw AppError.unauthorized('Sua sessão expirou. Faça login novamente.')
  }

  return prisma.$transaction(async (tx) => {
    const now = new Date()
    const nextSessionId = randomUUID()
    const claimed = await tx.session.updateMany({
      where: { id: existing.id, revokedAt: null, expiresAt: { gt: now } },
      data: { revokedAt: now, replacedById: nextSessionId },
    })

    if (claimed.count === 0) {
      // Corrida concorrente: outro request rotacionou ou revogou antes -> revoga toda a família.
      await tx.session.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: now },
      })
      await recordAudit({
        userId: existing.userId,
        action: 'auth.refresh_reuse_detected',
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        metadata: { familyId: existing.familyId, sessionId: existing.id, concurrent: true },
      })
      throw AppError.unauthorized('Sessão encerrada por segurança. Faça login novamente.')
    }

    const nextRefresh = generateOpaqueToken()
    const nextSession = await tx.session.create({
      data: {
        id: nextSessionId,
        userId: existing.userId,
        familyId: existing.familyId,
        tokenHash: hashToken(nextRefresh),
        ip: ctx.ip?.slice(0, 64),
        userAgent: ctx.userAgent?.slice(0, 512),
        expiresAt: refreshExpiresAt(now),
        lastUsedAt: now,
      },
    })

    const accessToken = signAccessToken({
      sub: existing.user.id,
      email: existing.user.email,
      role: existing.user.role,
      sid: nextSession.id,
    })

    return {
      user: toAuthUserView(existing.user),
      accessToken,
      expiresIn: accessTokenTtlSeconds(),
      refreshToken: nextRefresh,
    }
  })
}

export async function logout(refreshToken: string | undefined, ctx: RequestContext): Promise<void> {
  if (!refreshToken) return
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(refreshToken) } })
  if (!session || session.revokedAt) return

  await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } })
  await invalidateSessionCache([session.id])
  await recordAudit({ userId: session.userId, action: 'auth.logout', ip: ctx.ip, userAgent: ctx.userAgent })
}

export async function logoutAll(userId: string, ctx: RequestContext): Promise<void> {
  const active = await prisma.session.findMany({ where: { userId, revokedAt: null }, select: { id: true } })
  await prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } })
  await invalidateSessionCache(active.map((s) => s.id))
  await recordAudit({ userId, action: 'auth.logout_all', ip: ctx.ip, userAgent: ctx.userAgent })
}

export async function listSessions(userId: string, currentSessionId: string) {
  const sessions = await prisma.session.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastUsedAt: 'desc' },
    select: { id: true, ip: true, userAgent: true, lastUsedAt: true, createdAt: true, expiresAt: true },
  })
  return sessions.map((session) => ({ ...session, current: session.id === currentSessionId }))
}

export async function revokeSession(userId: string, sessionId: string, ctx: RequestContext): Promise<void> {
  const updated = await prisma.session.updateMany({
    where: { id: sessionId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  if (updated.count === 0) throw AppError.notFound('Sessão')
  await invalidateSessionCache([sessionId])
  await recordAudit({ userId, action: 'auth.session_revoked', ip: ctx.ip, userAgent: ctx.userAgent, metadata: { sessionId } })
}

export async function requestPasswordReset(email: string, ctx: RequestContext): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } })
  if (!user) return // Resposta idêntica para não vazar se o e-mail existe.

  const rawToken = generateOpaqueToken()
  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.updateMany({
      where: { userId: user.id, type: TokenType.PASSWORD_RESET, usedAt: null },
      data: { usedAt: new Date() },
    })
    await tx.verificationToken.create({
      data: {
        userId: user.id,
        type: TokenType.PASSWORD_RESET,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    })
  })

  await recordAudit({ userId: user.id, action: 'auth.password_reset_requested', ip: ctx.ip, userAgent: ctx.userAgent })
  await sendPasswordResetEmail(user.email, `${env.APP_URL}/entrar?reset=${rawToken}`)
}

export async function resetPassword(dto: ResetPasswordDto, ctx: RequestContext): Promise<void> {
  const record = await prisma.verificationToken.findUnique({
    where: { tokenHash: hashToken(dto.token) },
  })
  if (!record || record.type !== TokenType.PASSWORD_RESET || record.usedAt || record.expiresAt <= new Date()) {
    throw AppError.badRequest('Link de recuperação inválido ou expirado.')
  }

  const passwordHash = await hashPassword(dto.newPassword)
  const activeSessions = await prisma.session.findMany({ where: { userId: record.userId, revokedAt: null }, select: { id: true } })
  await prisma.$transaction(async (tx) => {
    const now = new Date()
    const claimed = await tx.verificationToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    })
    if (claimed.count === 0) {
      throw AppError.badRequest('Link de recuperação inválido ou expirado.')
    }
    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash, passwordChangedAt: now, failedLoginAttempts: 0, lockedUntil: null },
    })
    await tx.session.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: now } })
  })

  await invalidateSessionCache(activeSessions.map((s) => s.id))
  await recordAudit({ userId: record.userId, action: 'auth.password_reset', ip: ctx.ip, userAgent: ctx.userAgent })
}

export async function changePassword(userId: string, dto: ChangePasswordDto, ctx: RequestContext): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) throw AppError.notFound('Usuário')

  const valid = await verifyPassword(user.passwordHash, dto.currentPassword)
  if (!valid) throw new AppError(401, 'INVALID_CREDENTIALS', 'Senha atual incorreta.')

  const passwordHash = await hashPassword(dto.newPassword)
  const activeSessions = await prisma.session.findMany({ where: { userId, revokedAt: null }, select: { id: true } })
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash, passwordChangedAt: new Date() } })
    await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } })
  })

  await invalidateSessionCache(activeSessions.map((s) => s.id))
  await recordAudit({ userId, action: 'auth.password_changed', ip: ctx.ip, userAgent: ctx.userAgent })
}

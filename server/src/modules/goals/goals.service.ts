import { NotificationType } from '@prisma/client'
import { prisma } from '../../config/prisma.js'
import { invalidateUserFinanceCache } from '../../shared/cache-keys.js'
import { AppError } from '../../shared/errors.js'
import { formatDateOnly, parseDateOnly, toNumber } from '../../shared/money.js'
import type { ContributeGoalDto, CreateGoalDto, UpdateGoalDto } from './goals.schema.js'

export async function listGoals(userId: string) {
  const [goals, sums] = await Promise.all([
    prisma.goal.findMany({ where: { userId, archivedAt: null }, orderBy: { createdAt: 'asc' } }),
    prisma.goalContribution.groupBy({ by: ['goalId'], where: { userId }, _sum: { amount: true } }),
  ])

  const savedByGoal = new Map(sums.map((row) => [row.goalId, toNumber(row._sum.amount)]))

  return goals.map((goal) => {
    const saved = Math.max(savedByGoal.get(goal.id) ?? 0, 0)
    const target = toNumber(goal.targetAmount)
    const percent = target > 0 ? Math.min(Math.round((saved / target) * 100), 100) : 0
    return {
      id: goal.id,
      name: goal.name,
      saved,
      target,
      percent,
      dueDate: goal.dueDate ? formatDateOnly(goal.dueDate) : null,
      completedAt: goal.completedAt,
    }
  })
}

export async function createGoal(userId: string, dto: CreateGoalDto) {
  const goal = await prisma.$transaction(async (tx) => {
    const created = await tx.goal.create({
      data: {
        userId,
        name: dto.name,
        targetAmount: dto.targetAmount,
        dueDate: dto.dueDate ? parseDateOnly(dto.dueDate) : null,
        completedAt: dto.initialAmount >= dto.targetAmount ? new Date() : null,
      },
    })
    if (dto.initialAmount > 0) {
      await tx.goalContribution.create({
        data: { goalId: created.id, userId, amount: dto.initialAmount, note: 'Valor inicial' },
      })
    }
    return created
  })

  return {
    id: goal.id,
    name: goal.name,
    saved: dto.initialAmount,
    target: toNumber(goal.targetAmount),
    dueDate: goal.dueDate ? formatDateOnly(goal.dueDate) : null,
    completedAt: goal.completedAt,
  }
}

export async function updateGoal(userId: string, id: string, dto: UpdateGoalDto) {
  const existing = await prisma.goal.findFirst({ where: { id, userId } })
  if (!existing) throw AppError.notFound('Meta')

  const { archived, dueDate, ...fields } = dto

  return prisma.$transaction(async (tx) => {
    const agg = await tx.goalContribution.aggregate({ where: { goalId: id }, _sum: { amount: true } })
    const saved = Math.max(toNumber(agg._sum.amount), 0)
    const nextTarget = dto.targetAmount ?? toNumber(existing.targetAmount)
    const completedAt =
      dto.targetAmount !== undefined
        ? saved >= nextTarget
          ? (existing.completedAt ?? new Date())
          : null
        : existing.completedAt

    const updated = await tx.goal.update({
      where: { id },
      data: {
        ...fields,
        completedAt,
        ...(dueDate !== undefined ? { dueDate: dueDate ? parseDateOnly(dueDate) : null } : {}),
        ...(archived !== undefined ? { archivedAt: archived ? new Date() : null } : {}),
      },
    })

    const target = toNumber(updated.targetAmount)
    await invalidateUserFinanceCache(userId)
    return {
      id: updated.id,
      name: updated.name,
      saved,
      target,
      percent: target > 0 ? Math.min(Math.round((saved / target) * 100), 100) : 0,
      dueDate: updated.dueDate ? formatDateOnly(updated.dueDate) : null,
      completedAt: updated.completedAt,
    }
  })
}

export async function contributeToGoal(userId: string, goalId: string, dto: ContributeGoalDto) {
  return prisma.$transaction(async (tx) => {
    // Bloqueia a linha da meta para serializar resgates concorrentes e preservar saldo >= 0.
    const locked = await tx.$queryRaw<Array<{ id: string; name: string; target_amount: unknown; completed_at: Date | null }>>`
      SELECT id, name, target_amount, completed_at
      FROM goals
      WHERE id = ${goalId}::uuid AND user_id = ${userId}::uuid AND archived_at IS NULL
      FOR UPDATE
    `
    const goal = locked[0]
    if (!goal) throw AppError.notFound('Meta')

    const aggBefore = await tx.goalContribution.aggregate({
      where: { goalId },
      _sum: { amount: true },
    })
    const currentSaved = toNumber(aggBefore._sum.amount)
    const nextSaved = Math.round((currentSaved + dto.amount) * 100) / 100
    if (nextSaved < 0) {
      throw AppError.badRequest('O resgate não pode deixar o saldo da meta negativo.')
    }

    const contribution = await tx.goalContribution.create({
      data: { goalId, userId, amount: dto.amount, note: dto.note },
    })

    const target = toNumber(goal.target_amount as number)
    const completed = nextSaved >= target
    await tx.goal.update({
      where: { id: goalId },
      data: { completedAt: completed ? (goal.completed_at ?? new Date()) : null },
    })

    const percent = target > 0 ? (nextSaved / target) * 100 : 0
    const milestone = percent >= 100 ? 100 : percent >= 50 ? 50 : null
    if (milestone) {
      await tx.notification.upsert({
        where: { userId_dedupeKey: { userId, dedupeKey: `goal:${goalId}:${milestone}` } },
        update: {},
        create: {
          userId,
          type: NotificationType.GOAL_PROGRESS,
          title: goal.name,
          body:
            milestone === 100
              ? `Parabéns! Você atingiu 100% da meta ${goal.name}.`
              : `Você chegou a ${Math.round(percent)}% da meta ${goal.name}.`,
          dedupeKey: `goal:${goalId}:${milestone}`,
        },
      })
    }

    await invalidateUserFinanceCache(userId)
    return {
      contributionId: contribution.id,
      goalId,
      saved: nextSaved,
      target,
      percent: Math.min(Math.round(percent), 100),
      completed,
    }
  })
}

export async function deleteGoal(userId: string, id: string) {
  const deleted = await prisma.goal.deleteMany({ where: { id, userId } })
  if (deleted.count === 0) throw AppError.notFound('Meta')
}

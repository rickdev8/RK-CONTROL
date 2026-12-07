import { TransactionKind } from '@prisma/client'
import { prisma } from '../../config/prisma.js'
import { invalidateUserFinanceCache } from '../../shared/cache-keys.js'
import { AppError } from '../../shared/errors.js'
import { currentMonth, monthRange, toNumber } from '../../shared/money.js'
import type { UpdateBudgetDto, UpsertBudgetDto } from './budgets.schema.js'

export async function listBudgets(userId: string, month = currentMonth()) {
  const { start, end } = monthRange(month)

  const [budgets, spentRows] = await Promise.all([
    prisma.budget.findMany({
      where: { userId },
      include: { category: { select: { id: true, name: true, color: true, icon: true } } },
      orderBy: { category: { name: 'asc' } },
    }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        kind: TransactionKind.EXPENSE,
        deletedAt: null,
        categoryId: { not: null },
        occurredOn: { gte: start, lt: end },
      },
      _sum: { amount: true },
    }),
  ])

  const spentMap = new Map(spentRows.map((row) => [row.categoryId!, toNumber(row._sum.amount)]))

  return budgets.map((budget) => {
    const limit = toNumber(budget.limitAmount)
    const spent = spentMap.get(budget.categoryId) ?? 0
    const percent = limit > 0 ? Math.round((spent / limit) * 100) : 0
    return {
      id: budget.id,
      categoryId: budget.categoryId,
      category: budget.category.name,
      color: budget.category.color,
      icon: budget.category.icon,
      limit,
      spent,
      remaining: Math.max(Math.round((limit - spent) * 100) / 100, 0),
      percent,
      alertAt: budget.alertAt,
      month,
    }
  })
}

export async function upsertBudget(userId: string, dto: UpsertBudgetDto) {
  const category = await prisma.category.findFirst({ where: { id: dto.categoryId, userId } })
  if (!category) throw AppError.notFound('Categoria')
  if (category.kind !== TransactionKind.EXPENSE) {
    throw AppError.badRequest('Orçamentos só podem ser definidos para categorias de despesa.')
  }

  const budget = await prisma.budget.upsert({
    where: { categoryId: dto.categoryId },
    update: { limitAmount: dto.limitAmount, alertAt: dto.alertAt },
    create: { userId, categoryId: dto.categoryId, limitAmount: dto.limitAmount, alertAt: dto.alertAt },
    include: { category: true },
  })

  await invalidateUserFinanceCache(userId)
  return {
    id: budget.id,
    categoryId: budget.categoryId,
    category: budget.category.name,
    limit: toNumber(budget.limitAmount),
    alertAt: budget.alertAt,
  }
}

export async function updateBudget(userId: string, id: string, dto: UpdateBudgetDto) {
  const existing = await prisma.budget.findFirst({ where: { id, userId } })
  if (!existing) throw AppError.notFound('Orçamento')

  const updated = await prisma.budget.update({
    where: { id },
    data: dto,
    include: { category: true },
  })
  await invalidateUserFinanceCache(userId)
  return {
    id: updated.id,
    categoryId: updated.categoryId,
    category: updated.category.name,
    limit: toNumber(updated.limitAmount),
    alertAt: updated.alertAt,
  }
}

export async function deleteBudget(userId: string, id: string) {
  const deleted = await prisma.budget.deleteMany({ where: { id, userId } })
  if (deleted.count === 0) throw AppError.notFound('Orçamento')
  await invalidateUserFinanceCache(userId)
}

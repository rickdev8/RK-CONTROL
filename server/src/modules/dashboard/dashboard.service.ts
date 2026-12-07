import { TransactionKind, type Prisma } from '@prisma/client'
import { z } from 'zod'
import { isTest } from '../../config/env.js'
import { prisma } from '../../config/prisma.js'
import { cacheGet, cacheSet } from '../../config/redis.js'
import { dashboardCacheKey, reportsCacheKey } from '../../shared/cache-keys.js'
import { currentMonth, formatDateOnly, monthRange, monthShortLabel, shiftMonth, toNumber } from '../../shared/money.js'
import { monthSchema } from '../../shared/schemas.js'

export const dashboardQuerySchema = z.object({
  month: monthSchema.optional(),
})

export const reportsQuerySchema = z.object({
  months: z.coerce.number().int().min(1).max(24).default(6),
  endMonth: monthSchema.optional(),
})

export async function getDashboard(userId: string, month = currentMonth()) {
  const cacheKey = dashboardCacheKey(userId, month)
  if (!isTest) {
    const cached = await cacheGet<Awaited<ReturnType<typeof computeDashboard>>>(cacheKey)
    if (cached) return cached
  }
  const result = await computeDashboard(userId, month)
  if (!isTest) await cacheSet(cacheKey, result, 45)
  return result
}

async function computeDashboard(userId: string, month: string) {
  const { start, end } = monthRange(month)
  const prevMonth = shiftMonth(month, -1)
  const { start: prevStart, end: prevEnd } = monthRange(prevMonth)

  const [accounts, allTotals, monthTotals, prevMonthTotals, categoryExpenses, recentTransactions, unreadNotifications] =
    await Promise.all([
      prisma.account.findMany({ where: { userId, archivedAt: null }, select: { initialBalance: true } }),
      prisma.transaction.groupBy({
        by: ['kind'],
        where: { userId, deletedAt: null, account: { archivedAt: null } },
        _sum: { amount: true },
      }),
      prisma.transaction.groupBy({
        by: ['kind'],
        where: { userId, deletedAt: null, occurredOn: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
      prisma.transaction.groupBy({
        by: ['kind'],
        where: { userId, deletedAt: null, occurredOn: { gte: prevStart, lt: prevEnd } },
        _sum: { amount: true },
      }),
      prisma.transaction.groupBy({
        by: ['categoryId'],
        where: { userId, kind: TransactionKind.EXPENSE, deletedAt: null, occurredOn: { gte: start, lt: end } },
        _sum: { amount: true },
        orderBy: { _sum: { amount: 'desc' } },
      }),
      prisma.transaction.findMany({
        where: { userId, deletedAt: null },
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        take: 5,
        include: {
          account: { select: { id: true, name: true } },
          category: { select: { id: true, name: true, color: true, icon: true } },
        },
      }),
      prisma.notification.count({ where: { userId, readAt: null } }),
    ])

  const sumByKind = (rows: Array<{ kind: TransactionKind; _sum: { amount: Prisma.Decimal | null } }>) => {
    let income = 0
    let expense = 0
    for (const row of rows) {
      const value = toNumber(row._sum.amount)
      if (row.kind === TransactionKind.INCOME) income = value
      else expense = value
    }
    return { income, expense }
  }

  const initialSum = accounts.reduce((acc, a) => acc + toNumber(a.initialBalance), 0)
  const all = sumByKind(allTotals)
  const current = sumByKind(monthTotals)
  const prev = sumByKind(prevMonthTotals)
  const balance = Math.round((initialSum + all.income - all.expense) * 100) / 100

  const categoryIds = categoryExpenses.map((c) => c.categoryId).filter((id): id is string => Boolean(id))
  const categories = categoryIds.length
    ? await prisma.category.findMany({
        where: { id: { in: categoryIds } },
        include: { budget: { select: { limitAmount: true } } },
      })
    : []
  const categoryMap = new Map(categories.map((c) => [c.id, c]))

  const categoryBreakdown = categoryExpenses.map((row) => {
    const cat = row.categoryId ? categoryMap.get(row.categoryId) : undefined
    const spent = toNumber(row._sum.amount)
    const limit = cat?.budget ? toNumber(cat.budget.limitAmount) : 0
    return {
      categoryId: row.categoryId,
      category: cat?.name ?? 'Sem categoria',
      color: cat?.color ?? '#68766E',
      icon: cat?.icon ?? '•',
      spent,
      limit,
    }
  })

  const savingsRate = current.income > 0 ? Math.max(Math.round(((current.income - current.expense) / current.income) * 100), 0) : 0

  return {
    month,
    balance,
    monthIncome: current.income,
    monthExpense: current.expense,
    monthNet: Math.round((current.income - current.expense) * 100) / 100,
    prevMonthIncome: prev.income,
    prevMonthExpense: prev.expense,
    savingsRate,
    unreadNotifications,
    categoryBreakdown,
    recentTransactions: recentTransactions.map((t) => ({
      id: t.id,
      description: t.description,
      amount: toNumber(t.amount),
      kind: t.kind,
      occurredOn: formatDateOnly(t.occurredOn),
      origin: t.origin,
      account: t.account,
      category: t.category,
    })),
  }
}

export async function getMonthlyReport(userId: string, monthsCount = 6, endMonth = currentMonth()) {
  const cacheKey = reportsCacheKey(userId, monthsCount, endMonth)
  if (!isTest) {
    const cached = await cacheGet<Array<{ month: string; label: string; entradas: number; saidas: number; saldo: number }>>(cacheKey)
    if (cached) return cached
  }
  const startMonth = shiftMonth(endMonth, -(monthsCount - 1))
  const { start } = monthRange(startMonth)
  const { end } = monthRange(endMonth)

  // Agrega por mês diretamente no PostgreSQL para evitar trafegar todas as linhas.
  const rows = await prisma.$queryRaw<Array<{ ym: string; kind: TransactionKind; total: string }>>`
    SELECT to_char(occurred_on, 'YYYY-MM') AS ym, kind, SUM(amount)::text AS total
    FROM transactions
    WHERE user_id = ${userId}::uuid
      AND deleted_at IS NULL
      AND occurred_on >= ${start}
      AND occurred_on < ${end}
    GROUP BY ym, kind
    ORDER BY ym ASC
  `

  const map = new Map<string, { entradas: number; saidas: number }>()
  for (let i = 0; i < monthsCount; i++) {
    map.set(shiftMonth(startMonth, i), { entradas: 0, saidas: 0 })
  }

  for (const row of rows) {
    const entry = map.get(row.ym)
    if (!entry) continue
    const val = Math.round(Number(row.total) * 100) / 100
    if (row.kind === TransactionKind.INCOME) entry.entradas = val
    else entry.saidas = val
  }

  const result = Array.from(map.entries()).map(([ym, totals]) => ({
    month: ym,
    label: monthShortLabel(ym),
    entradas: totals.entradas,
    saidas: totals.saidas,
    saldo: Math.round((totals.entradas - totals.saidas) * 100) / 100,
  }))
  if (!isTest) await cacheSet(cacheKey, result, 60)
  return result
}

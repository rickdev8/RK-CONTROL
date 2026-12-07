import { NotificationType, TransactionKind, type Prisma } from '@prisma/client'
import { prisma } from '../../config/prisma.js'
import { invalidateUserFinanceCache } from '../../shared/cache-keys.js'
import { AppError } from '../../shared/errors.js'
import { formatDateOnly, monthRange, parseDateOnly, toNumber } from '../../shared/money.js'
import { pageArgs, pageMeta } from '../../shared/pagination.js'
import type { CreateTransactionDto, ListTransactionsQuery, UpdateTransactionDto } from './transactions.schema.js'

const transactionSelect = {
  id: true,
  kind: true,
  amount: true,
  description: true,
  notes: true,
  occurredOn: true,
  origin: true,
  sourceText: true,
  sourceImageName: true,
  recurring: true,
  createdAt: true,
  account: { select: { id: true, name: true, type: true } },
  category: { select: { id: true, name: true, color: true, icon: true } },
} satisfies Prisma.TransactionSelect

type TransactionRow = Prisma.TransactionGetPayload<{ select: typeof transactionSelect }>

function serializeTransaction(row: TransactionRow) {
  return {
    id: row.id,
    kind: row.kind,
    amount: toNumber(row.amount),
    description: row.description,
    notes: row.notes,
    occurredOn: formatDateOnly(row.occurredOn),
    origin: row.origin,
    sourceText: row.sourceText,
    sourceImageName: row.sourceImageName,
    recurring: row.recurring,
    createdAt: row.createdAt,
    account: row.account,
    category: row.category,
  }
}

function buildWhere(userId: string, q: Omit<ListTransactionsQuery, 'page' | 'pageSize' | 'sort'>): Prisma.TransactionWhereInput {
  const where: Prisma.TransactionWhereInput = { userId, deletedAt: null }
  if (q.kind) where.kind = q.kind
  if (q.categoryId) where.categoryId = q.categoryId
  if (q.accountId) where.accountId = q.accountId
  if (q.dateFrom || q.dateTo) {
    where.occurredOn = {
      ...(q.dateFrom ? { gte: parseDateOnly(q.dateFrom) } : {}),
      ...(q.dateTo ? { lte: parseDateOnly(q.dateTo) } : {}),
    }
  }
  if (q.minAmount !== undefined || q.maxAmount !== undefined) {
    where.amount = {
      ...(q.minAmount !== undefined ? { gte: q.minAmount } : {}),
      ...(q.maxAmount !== undefined ? { lte: q.maxAmount } : {}),
    }
  }
  if (q.search) {
    where.OR = [
      { description: { contains: q.search, mode: 'insensitive' } },
      { notes: { contains: q.search, mode: 'insensitive' } },
      { category: { name: { contains: q.search, mode: 'insensitive' } } },
      { account: { name: { contains: q.search, mode: 'insensitive' } } },
    ]
  }
  return where
}

function buildOrderBy(sort: ListTransactionsQuery['sort']): Prisma.TransactionOrderByWithRelationInput[] {
  switch (sort) {
    case 'oldest':
      return [{ occurredOn: 'asc' }, { createdAt: 'asc' }]
    case 'highest-income':
      return [{ kind: 'asc' }, { amount: 'desc' }, { occurredOn: 'desc' }]
    case 'lowest-income':
      return [{ kind: 'asc' }, { amount: 'asc' }, { occurredOn: 'desc' }]
    case 'highest-expense':
      return [{ kind: 'desc' }, { amount: 'desc' }, { occurredOn: 'desc' }]
    case 'lowest-expense':
      return [{ kind: 'desc' }, { amount: 'asc' }, { occurredOn: 'desc' }]
    case 'recent':
    default:
      return [{ occurredOn: 'desc' }, { createdAt: 'desc' }]
  }
}

export async function listTransactions(userId: string, q: ListTransactionsQuery) {
  const where = buildWhere(userId, q)
  const orderBy = buildOrderBy(q.sort)

  const [total, rows] = await Promise.all([
    prisma.transaction.count({ where }),
    prisma.transaction.findMany({ where, orderBy, select: transactionSelect, ...pageArgs(q.page, q.pageSize) }),
  ])

  return { items: rows.map(serializeTransaction), meta: pageMeta(q.page, q.pageSize, total) }
}

/** Verifica se a despesa recém-criada/atualizada ultrapassou o limite de alerta do orçamento. */
async function maybeNotifyBudget(tx: Prisma.TransactionClient, userId: string, categoryId: string, occurredOn: Date) {
  const [userPref, budget] = await Promise.all([
    tx.user.findUnique({ where: { id: userId }, select: { budgetAlerts: true } }),
    tx.budget.findFirst({ where: { userId, categoryId }, include: { category: true } }),
  ])
  if (!userPref?.budgetAlerts || !budget) return

  const month = formatDateOnly(occurredOn).slice(0, 7)
  const { start, end } = monthRange(month)
  const spentAgg = await tx.transaction.aggregate({
    where: { userId, categoryId, kind: TransactionKind.EXPENSE, deletedAt: null, occurredOn: { gte: start, lt: end } },
    _sum: { amount: true },
  })
  const spent = toNumber(spentAgg._sum.amount)
  const limit = toNumber(budget.limitAmount)
  if (limit <= 0) return

  const percent = (spent / limit) * 100
  const threshold = percent >= 100 ? 100 : percent >= budget.alertAt ? budget.alertAt : null
  if (!threshold) return

  await tx.notification.upsert({
    where: { userId_dedupeKey: { userId, dedupeKey: `budget:${budget.id}:${month}:${threshold}` } },
    update: {},
    create: {
      userId,
      type: NotificationType.BUDGET_ALERT,
      title: `Orçamento de ${budget.category.name}`,
      body:
        threshold === 100
          ? `Você atingiu 100% do limite mensal de ${budget.category.name}.`
          : `Você já usou ${Math.round(percent)}% do limite mensal de ${budget.category.name}.`,
      dedupeKey: `budget:${budget.id}:${month}:${threshold}`,
    },
  })
}

async function assertOwnership(userId: string, kind: TransactionKind, accountId?: string, categoryId?: string | null) {
  if (accountId) {
    const account = await prisma.account.findFirst({ where: { id: accountId, userId }, select: { id: true } })
    if (!account) throw AppError.notFound('Conta')
  }
  if (categoryId) {
    const category = await prisma.category.findFirst({ where: { id: categoryId, userId }, select: { id: true, kind: true } })
    if (!category) throw AppError.notFound('Categoria')
    if (category.kind !== kind) {
      throw AppError.badRequest('A categoria selecionada não corresponde ao tipo da transação.')
    }
  }
}

export async function createTransaction(userId: string, dto: CreateTransactionDto) {
  await assertOwnership(userId, dto.kind, dto.accountId, dto.categoryId)
  const occurredOn = parseDateOnly(dto.occurredOn)

  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.transaction.create({
      data: {
        userId,
        accountId: dto.accountId,
        categoryId: dto.categoryId ?? null,
        kind: dto.kind,
        amount: dto.amount,
        description: dto.description,
        notes: dto.notes,
        occurredOn,
        origin: dto.origin,
        sourceText: dto.sourceText,
        sourceImageName: dto.sourceImageName,
        recurring: dto.recurring,
      },
      select: transactionSelect,
    })

    if (dto.kind === TransactionKind.EXPENSE && dto.categoryId) {
      await maybeNotifyBudget(tx, userId, dto.categoryId, occurredOn)
    }

    return created
  })

  await invalidateUserFinanceCache(userId)
  return serializeTransaction(row)
}

export async function updateTransaction(userId: string, id: string, dto: UpdateTransactionDto) {
  const existing = await prisma.transaction.findFirst({ where: { id, userId, deletedAt: null } })
  if (!existing) throw AppError.notFound('Transação')

  const effectiveKind = dto.kind ?? existing.kind
  const effectiveCategoryId = dto.categoryId !== undefined ? dto.categoryId : existing.categoryId
  await assertOwnership(userId, effectiveKind, dto.accountId, effectiveCategoryId)

  const { occurredOn, ...fields } = dto
  const nextOccurredOn = occurredOn ? parseDateOnly(occurredOn) : existing.occurredOn

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.transaction.update({
      where: { id },
      data: {
        ...fields,
        ...(occurredOn ? { occurredOn: nextOccurredOn } : {}),
      },
      select: transactionSelect,
    })

    if (effectiveKind === TransactionKind.EXPENSE && effectiveCategoryId) {
      await maybeNotifyBudget(tx, userId, effectiveCategoryId, nextOccurredOn)
    }

    return row
  })

  await invalidateUserFinanceCache(userId)
  return serializeTransaction(updated)
}

export async function deleteTransaction(userId: string, id: string) {
  const deleted = await prisma.transaction.updateMany({
    where: { id, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  })
  if (deleted.count === 0) throw AppError.notFound('Transação')
  await invalidateUserFinanceCache(userId)
}

/** Protege células CSV contra CSV/Formula Injection em Excel/Sheets (=, +, -, @, tab, CR, LF). */
export function escapeCsvCell(raw: string): string {
  const safe = /^[\s\u00A0]*[=+\-@\t\r\n]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replace(/"/g, '""')}"`
}

export async function exportTransactionsCsv(userId: string, q: ListTransactionsQuery): Promise<string> {
  const where = buildWhere(userId, q)
  const orderBy = buildOrderBy(q.sort)
  const rows = await prisma.transaction.findMany({ where, orderBy, select: transactionSelect, take: 5000 })

  const header = ['Data', 'Descrição', 'Categoria', 'Conta', 'Tipo', 'Valor']
  const lines = rows.map((row) => [
    formatDateOnly(row.occurredOn),
    row.description,
    row.category?.name ?? 'Sem categoria',
    row.account.name,
    row.kind === TransactionKind.INCOME ? 'Entrada' : 'Saída',
    toNumber(row.amount).toFixed(2),
  ])

  return `\uFEFF${[header, ...lines].map((line) => line.map(escapeCsvCell).join(';')).join('\n')}`
}

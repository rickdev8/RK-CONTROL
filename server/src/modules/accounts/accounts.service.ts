import { TransactionKind, type Account } from '@prisma/client'
import { prisma } from '../../config/prisma.js'
import { invalidateUserFinanceCache } from '../../shared/cache-keys.js'
import { AppError } from '../../shared/errors.js'
import { toNumber } from '../../shared/money.js'
import type { CreateAccountDto, UpdateAccountDto } from './accounts.schema.js'

export type AccountView = {
  id: string
  name: string
  type: Account['type']
  initialBalance: number
  currentBalance: number
  color: string | null
  archivedAt: Date | null
}

export async function listAccounts(userId: string, includeArchived = false): Promise<AccountView[]> {
  const [accounts, totals] = await Promise.all([
    prisma.account.findMany({
      where: { userId, ...(includeArchived ? {} : { archivedAt: null }) },
      orderBy: [{ archivedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }],
    }),
    prisma.transaction.groupBy({
      by: ['accountId', 'kind'],
      where: { userId, deletedAt: null },
      _sum: { amount: true },
    }),
  ])

  const netByAccount = new Map<string, number>()
  for (const row of totals) {
    const amount = toNumber(row._sum.amount)
    const signed = row.kind === TransactionKind.INCOME ? amount : -amount
    netByAccount.set(row.accountId, Math.round(((netByAccount.get(row.accountId) ?? 0) + signed) * 100) / 100)
  }

  return accounts.map((account) => {
    const initial = toNumber(account.initialBalance)
    const net = netByAccount.get(account.id) ?? 0
    return {
      id: account.id,
      name: account.name,
      type: account.type,
      initialBalance: initial,
      currentBalance: Math.round((initial + net) * 100) / 100,
      color: account.color,
      archivedAt: account.archivedAt,
    }
  })
}

export async function createAccount(userId: string, dto: CreateAccountDto): Promise<AccountView> {
  const account = await prisma.account.create({
    data: {
      userId,
      name: dto.name,
      type: dto.type,
      initialBalance: dto.initialBalance,
      color: dto.color,
    },
  })
  const initial = toNumber(account.initialBalance)
  await invalidateUserFinanceCache(userId)
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    initialBalance: initial,
    currentBalance: initial,
    color: account.color,
    archivedAt: account.archivedAt,
  }
}

export async function updateAccount(userId: string, id: string, dto: UpdateAccountDto): Promise<AccountView> {
  const existing = await prisma.account.findFirst({ where: { id, userId } })
  if (!existing) throw AppError.notFound('Conta')

  const { archived, ...fields } = dto
  const [updated, totals] = await Promise.all([
    prisma.account.update({
      where: { id },
      data: {
        ...fields,
        ...(archived !== undefined ? { archivedAt: archived ? new Date() : null } : {}),
      },
    }),
    prisma.transaction.groupBy({
      by: ['kind'],
      where: { userId, accountId: id, deletedAt: null },
      _sum: { amount: true },
    }),
  ])

  let net = 0
  for (const row of totals) {
    const amount = toNumber(row._sum.amount)
    net += row.kind === TransactionKind.INCOME ? amount : -amount
  }
  const initial = toNumber(updated.initialBalance)
  await invalidateUserFinanceCache(userId)
  return {
    id: updated.id,
    name: updated.name,
    type: updated.type,
    initialBalance: initial,
    currentBalance: Math.round((initial + net) * 100) / 100,
    color: updated.color,
    archivedAt: updated.archivedAt,
  }
}

export async function deleteAccount(userId: string, id: string): Promise<{ archived: boolean }> {
  const existing = await prisma.account.findFirst({ where: { id, userId } })
  if (!existing) throw AppError.notFound('Conta')

  const txCount = await prisma.transaction.count({ where: { accountId: id, userId } })
  if (txCount > 0) {
    // Preserva o histórico: arquiva a conta em vez de quebrar referências.
    await prisma.account.update({ where: { id }, data: { archivedAt: new Date() } })
    await invalidateUserFinanceCache(userId)
    return { archived: true }
  }

  await prisma.account.delete({ where: { id } })
  await invalidateUserFinanceCache(userId)
  return { archived: false }
}

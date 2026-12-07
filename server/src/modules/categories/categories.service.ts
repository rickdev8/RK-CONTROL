import { TransactionKind } from '@prisma/client'
import { prisma } from '../../config/prisma.js'
import { invalidateUserFinanceCache } from '../../shared/cache-keys.js'
import { AppError } from '../../shared/errors.js'
import { toNumber } from '../../shared/money.js'
import { pageArgs, pageMeta } from '../../shared/pagination.js'
import type { CreateCategoryDto, UpdateCategoryDto } from './categories.schema.js'

export async function listCategories(userId: string, kind?: TransactionKind) {
  const categories = await prisma.category.findMany({
    where: { userId, archivedAt: null, ...(kind ? { kind } : {}) },
    include: { budget: { select: { id: true, limitAmount: true, alertAt: true } } },
    orderBy: [{ kind: 'asc' }, { name: 'asc' }],
  })
  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    kind: category.kind,
    color: category.color,
    icon: category.icon,
    budget: category.budget ? toNumber(category.budget.limitAmount) : 0,
  }))
}

export async function listCategoriesPaged(userId: string, opts: { kind?: TransactionKind; page: number; pageSize: number }) {
  const where = { userId, archivedAt: null, ...(opts.kind ? { kind: opts.kind } : {}) }
  const [total, categories] = await Promise.all([
    prisma.category.count({ where }),
    prisma.category.findMany({
      where,
      include: { budget: { select: { id: true, limitAmount: true, alertAt: true } } },
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
      ...pageArgs(opts.page, opts.pageSize),
    }),
  ])

  return {
    items: categories.map((category) => ({
      id: category.id,
      name: category.name,
      kind: category.kind,
      color: category.color,
      icon: category.icon,
      budget: category.budget ? toNumber(category.budget.limitAmount) : 0,
    })),
    meta: pageMeta(opts.page, opts.pageSize, total),
  }
}

export async function createCategory(userId: string, dto: CreateCategoryDto) {
  const icon = dto.icon ?? dto.name.charAt(0).toUpperCase()
  const category = await prisma.category.create({
    data: {
      userId,
      name: dto.name,
      kind: dto.kind,
      color: dto.color,
      icon,
      ...(dto.budgetLimit && dto.kind === TransactionKind.EXPENSE
        ? { budget: { create: { userId, limitAmount: dto.budgetLimit } } }
        : {}),
    },
    include: { budget: true },
  })

  await invalidateUserFinanceCache(userId)
  return {
    id: category.id,
    name: category.name,
    kind: category.kind,
    color: category.color,
    icon: category.icon,
    budget: category.budget ? toNumber(category.budget.limitAmount) : 0,
  }
}

export async function updateCategory(userId: string, id: string, dto: UpdateCategoryDto) {
  const existing = await prisma.category.findFirst({ where: { id, userId }, include: { budget: true } })
  if (!existing) throw AppError.notFound('Categoria')

  const { budgetLimit, archived, ...fields } = dto

  const updated = await prisma.$transaction(async (tx) => {
    if (budgetLimit !== undefined) {
      if (budgetLimit === null) {
        await tx.budget.deleteMany({ where: { categoryId: id, userId } })
      } else if (existing.kind === TransactionKind.EXPENSE) {
        await tx.budget.upsert({
          where: { categoryId: id },
          update: { limitAmount: budgetLimit },
          create: { userId, categoryId: id, limitAmount: budgetLimit },
        })
      }
    }

    return tx.category.update({
      where: { id },
      data: {
        ...fields,
        ...(archived !== undefined ? { archivedAt: archived ? new Date() : null } : {}),
      },
      include: { budget: true },
    })
  })

  await invalidateUserFinanceCache(userId)
  return {
    id: updated.id,
    name: updated.name,
    kind: updated.kind,
    color: updated.color,
    icon: updated.icon,
    budget: updated.budget ? toNumber(updated.budget.limitAmount) : 0,
  }
}

export async function deleteCategory(userId: string, id: string) {
  const existing = await prisma.category.findFirst({ where: { id, userId } })
  if (!existing) throw AppError.notFound('Categoria')

  const txCount = await prisma.transaction.count({ where: { categoryId: id, userId } })
  if (txCount > 0) {
    await prisma.category.update({ where: { id }, data: { archivedAt: new Date() } })
    return { archived: true }
  }

  await prisma.category.delete({ where: { id } })
  return { archived: false }
}

import { TransactionKind, TransactionOrigin } from '@prisma/client'
import { z } from 'zod'
import { cleanText, dateOnlySchema, moneySchema, paginationSchema, positiveMoneySchema, uuidSchema } from '../../shared/schemas.js'

export const sortOptions = [
  'recent',
  'oldest',
  'highest-income',
  'lowest-income',
  'highest-expense',
  'lowest-expense',
] as const

export const listTransactionsQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  kind: z.nativeEnum(TransactionKind).optional(),
  categoryId: uuidSchema.optional(),
  accountId: uuidSchema.optional(),
  dateFrom: dateOnlySchema.optional(),
  dateTo: dateOnlySchema.optional(),
  minAmount: moneySchema.optional(),
  maxAmount: moneySchema.optional(),
  sort: z.enum(sortOptions).default('recent'),
})

export const createTransactionSchema = z.object({
  accountId: uuidSchema,
  categoryId: uuidSchema.nullable().optional(),
  kind: z.nativeEnum(TransactionKind),
  amount: positiveMoneySchema,
  description: cleanText(160),
  notes: cleanText(1000).optional(),
  occurredOn: dateOnlySchema,
  origin: z.nativeEnum(TransactionOrigin).default(TransactionOrigin.MANUAL),
  sourceText: z.string().trim().max(2000).optional(),
  sourceImageName: z.string().trim().max(255).optional(),
  recurring: z.boolean().default(false),
})

export const updateTransactionSchema = z
  .object({
    accountId: uuidSchema.optional(),
    categoryId: uuidSchema.nullable().optional(),
    kind: z.nativeEnum(TransactionKind).optional(),
    amount: positiveMoneySchema.optional(),
    description: cleanText(160).optional(),
    notes: cleanText(1000).nullable().optional(),
    occurredOn: dateOnlySchema.optional(),
    recurring: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'Envie ao menos um campo para atualizar.')

export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>
export type CreateTransactionDto = z.infer<typeof createTransactionSchema>
export type UpdateTransactionDto = z.infer<typeof updateTransactionSchema>

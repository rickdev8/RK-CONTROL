import { TransactionKind } from '@prisma/client'
import { z } from 'zod'
import { cleanText, hexColorSchema, positiveMoneySchema } from '../../shared/schemas.js'

export const createCategorySchema = z.object({
  name: cleanText(60),
  kind: z.nativeEnum(TransactionKind).default(TransactionKind.EXPENSE),
  color: hexColorSchema.default('#167A68'),
  icon: cleanText(8).optional(),
  budgetLimit: positiveMoneySchema.optional(),
})

export const updateCategorySchema = z
  .object({
    name: cleanText(60).optional(),
    color: hexColorSchema.optional(),
    icon: cleanText(8).optional(),
    budgetLimit: positiveMoneySchema.nullable().optional(),
    archived: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'Envie ao menos um campo para atualizar.')

export const listCategoriesQuerySchema = z.object({
  kind: z.nativeEnum(TransactionKind).optional(),
  page: z.coerce.number().int().min(1).max(10_000).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
})

export type CreateCategoryDto = z.infer<typeof createCategorySchema>
export type UpdateCategoryDto = z.infer<typeof updateCategorySchema>

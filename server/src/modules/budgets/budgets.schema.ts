import { z } from 'zod'
import { monthSchema, positiveMoneySchema, uuidSchema } from '../../shared/schemas.js'

export const listBudgetsQuerySchema = z.object({
  month: monthSchema.optional(),
})

export const upsertBudgetSchema = z.object({
  categoryId: uuidSchema,
  limitAmount: positiveMoneySchema,
  alertAt: z.coerce.number().int().min(10).max(100).default(80),
})

export const updateBudgetSchema = z
  .object({
    limitAmount: positiveMoneySchema.optional(),
    alertAt: z.coerce.number().int().min(10).max(100).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'Envie ao menos um campo para atualizar.')

export type UpsertBudgetDto = z.infer<typeof upsertBudgetSchema>
export type UpdateBudgetDto = z.infer<typeof updateBudgetSchema>

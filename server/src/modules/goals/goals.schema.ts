import { z } from 'zod'
import { cleanText, dateOnlySchema, moneySchema, positiveMoneySchema } from '../../shared/schemas.js'

export const createGoalSchema = z.object({
  name: cleanText(100),
  targetAmount: positiveMoneySchema,
  dueDate: dateOnlySchema.optional(),
  initialAmount: moneySchema.refine((n) => n >= 0, 'O valor inicial não pode ser negativo.').default(0),
})

export const updateGoalSchema = z
  .object({
    name: cleanText(100).optional(),
    targetAmount: positiveMoneySchema.optional(),
    dueDate: dateOnlySchema.nullable().optional(),
    archived: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'Envie ao menos um campo para atualizar.')

export const contributeGoalSchema = z.object({
  amount: moneySchema.refine((n) => n !== 0, 'Informe um valor diferente de zero.'),
  note: cleanText(200).optional(),
})

export type CreateGoalDto = z.infer<typeof createGoalSchema>
export type UpdateGoalDto = z.infer<typeof updateGoalSchema>
export type ContributeGoalDto = z.infer<typeof contributeGoalSchema>

import { AccountType } from '@prisma/client'
import { z } from 'zod'
import { cleanText, hexColorSchema, moneySchema } from '../../shared/schemas.js'

export const createAccountSchema = z.object({
  name: cleanText(80),
  type: z.nativeEnum(AccountType),
  initialBalance: moneySchema.default(0),
  color: hexColorSchema.optional(),
})

export const updateAccountSchema = z
  .object({
    name: cleanText(80).optional(),
    type: z.nativeEnum(AccountType).optional(),
    initialBalance: moneySchema.optional(),
    color: hexColorSchema.nullable().optional(),
    archived: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'Envie ao menos um campo para atualizar.')

export const listAccountsQuerySchema = z.object({
  includeArchived: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
})

export type CreateAccountDto = z.infer<typeof createAccountSchema>
export type UpdateAccountDto = z.infer<typeof updateAccountSchema>

import { ThemePreference } from '@prisma/client'
import { z } from 'zod'
import { cleanText } from '../../shared/schemas.js'

const avatarUrlSchema = z
  .string()
  .max(400_000, 'Imagem muito grande. Escolha uma foto menor.')
  .refine(
    (value) => /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) || /^https:\/\/\S+$/.test(value),
    'Formato de imagem inválido. Use PNG, JPG ou WebP.',
  )

export const updateProfileSchema = z
  .object({
    name: cleanText(120).optional(),
    avatarUrl: avatarUrlSchema.nullable().optional(),
    currency: z.string().trim().toUpperCase().length(3, 'Use código ISO de 3 letras, ex.: BRL.').optional(),
    locale: cleanText(10).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'Envie ao menos um campo para atualizar.')

export const updatePreferencesSchema = z
  .object({
    theme: z.nativeEnum(ThemePreference).optional(),
    budgetAlerts: z.boolean().optional(),
    weeklySummary: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'Envie ao menos uma preferência para atualizar.')

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Confirme sua senha para excluir a conta.').max(128),
})

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>
export type UpdatePreferencesDto = z.infer<typeof updatePreferencesSchema>

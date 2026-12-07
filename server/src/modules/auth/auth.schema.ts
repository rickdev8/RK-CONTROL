import { z } from 'zod'
import { cleanText, uuidSchema } from '../../shared/schemas.js'

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Digite um e-mail válido.')
  .max(254, 'E-mail muito longo.')

const passwordSchema = z
  .string()
  .min(8, 'A senha precisa ter pelo menos 8 caracteres.')
  .max(128, 'A senha pode ter no máximo 128 caracteres.')
  .refine((value) => /[a-zA-Z]/.test(value) && /\d/.test(value), {
    message: 'A senha precisa conter letras e números.',
  })

export const registerSchema = z.object({
  name: cleanText(120),
  email: emailSchema,
  password: passwordSchema,
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Informe sua senha.').max(128),
})

export const forgotPasswordSchema = z.object({
  email: emailSchema,
})

export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'Token inválido.'),
  newPassword: passwordSchema,
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Informe sua senha atual.').max(128),
  newPassword: passwordSchema,
})

export const sessionParamsSchema = z.object({
  id: uuidSchema,
})

export type RegisterDto = z.infer<typeof registerSchema>
export type LoginDto = z.infer<typeof loginSchema>
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>

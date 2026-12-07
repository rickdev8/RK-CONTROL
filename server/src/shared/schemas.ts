import { z } from 'zod'

const brMoneyRegex = /^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/
const usMoneyRegex = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/

/** Valores monetários: aceita number ou string ("1234.56" / "1.234,56"), máx. 2 casas. */
export const moneySchema = z
  .union([z.number(), z.string()])
  .transform((value, ctx) => {
    let n: number
    if (typeof value === 'number') {
      n = value
    } else {
      const cleaned = value.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '')
      if (!cleaned) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Valor inválido.' })
        return z.NEVER
      }
      if (brMoneyRegex.test(cleaned)) {
        n = Number(cleaned.replace(/\./g, '').replace(',', '.'))
      } else if (usMoneyRegex.test(cleaned)) {
        n = Number(cleaned.replace(/,/g, ''))
      } else {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Valor inválido.' })
        return z.NEVER
      }
    }
    if (!Number.isFinite(n)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Valor inválido.' })
      return z.NEVER
    }
    return Math.round(n * 100) / 100
  })
  .refine((n) => Math.abs(n) <= 999_999_999_999.99, 'Valor muito alto.')

export const positiveMoneySchema = moneySchema.refine((n) => n > 0, 'O valor precisa ser maior que zero.')

export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD.')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }, 'Data inválida.')

export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use o formato AAAA-MM.')

export const uuidSchema = z.string().uuid('Identificador inválido.')
export const idParamsSchema = z.object({ id: uuidSchema })

export const hexColorSchema = z.string().regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, 'Use uma cor hexadecimal, ex.: #167A68.')

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})

/** Texto do usuário: trim e remove caracteres de controle. */
export const cleanText = (max: number) =>
  z
    .string()
    .transform((value) => value.replace(/\p{Cc}/gu, '').trim())
    .pipe(z.string().min(1, 'Campo obrigatório.').max(max, `Máximo de ${max} caracteres.`))

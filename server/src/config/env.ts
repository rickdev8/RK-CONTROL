import { z } from 'zod'

const booleanString = z
  .enum(['true', 'false', '1', '0', ''])
  .default('false')
  .transform((value) => value === 'true' || value === '1')

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3333),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url().optional(),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET precisa ter pelo menos 32 caracteres'),
  JWT_ACCESS_TTL: z
    .string()
    .regex(/^\d+[smhd]$/, 'Use o formato 15m, 1h, 30s...')
    .default('15m'),
  JWT_ISSUER: z.string().default('rk-control-api'),
  JWT_AUDIENCE: z.string().default('rk-control-web'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),

  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  COOKIE_DOMAIN: z
    .string()
    .optional()
    .transform((value) => (value ? value : undefined)),
  COOKIE_SECURE: booleanString,
  APP_URL: z.string().url().default('http://localhost:3000'),

  MAX_FAILED_LOGINS: z.coerce.number().int().min(1).default(5),
  LOCKOUT_MINUTES: z.coerce.number().int().min(1).default(15),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),

  LLM_BASE_URL: z
    .string()
    .optional()
    .transform((value) => (value ? value.replace(/\/+$/, '') : undefined)),
  LLM_API_KEY: z.string().optional().transform((value) => (value ? value.trim() : undefined)),
  LLM_API_KEYS: z
    .string()
    .optional()
    .transform((value) =>
      value
        ? value
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean)
        : [],
    ),
  LLM_MODEL: z.string().default('gemini-3.6-flash'),
  LLM_FALLBACK_MODEL: z
    .string()
    .optional()
    .default('gemini-3.5-flash-lite')
    .transform((value) => (value ? value.trim() : undefined)),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(10_000),

  RESEND_API_KEY: z.string().optional().transform((value) => (value ? value.trim() : undefined)),
  EMAIL_FROM: z.string().default('RK control <onboarding@resend.dev>'),

  REDIS_URL: z
    .string()
    .optional()
    .transform((value) => (value ? value : undefined)),
})

export type Env = z.infer<typeof envSchema>

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n')
    // Falhar cedo: a aplicação não deve subir com configuração inválida.
    throw new Error(`Variáveis de ambiente inválidas:\n${issues}`)
  }
  const env = parsed.data
  if (env.NODE_ENV === 'production' && !env.COOKIE_SECURE) {
    throw new Error('COOKIE_SECURE precisa ser true em produção.')
  }
  return env
}

export const env = loadEnv()
export const isProduction = env.NODE_ENV === 'production'
export const isTest = env.NODE_ENV === 'test'

/** Pool consolidado de chaves da IA (LLM_API_KEYS + LLM_API_KEY, sem duplicatas). */
export function getLlmApiKeys(): string[] {
  const keys = [...env.LLM_API_KEYS]
  if (env.LLM_API_KEY && !keys.includes(env.LLM_API_KEY)) {
    keys.push(env.LLM_API_KEY)
  }
  return keys
}

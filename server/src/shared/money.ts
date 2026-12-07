import { Prisma } from '@prisma/client'

/** Converte Decimal do Prisma para number com 2 casas (seguro para valores < 2^53 centavos). */
export function toNumber(value: Prisma.Decimal | number | null | undefined): number {
  if (value === null || value === undefined) return 0
  const n = typeof value === 'number' ? value : value.toNumber()
  return Math.round(n * 100) / 100
}

/** Soma valores monetários sem erro de ponto flutuante (via Decimal). */
export function sumMoney(values: Array<Prisma.Decimal | number>): number {
  return toNumber(values.reduce<Prisma.Decimal>((acc, value) => acc.plus(value), new Prisma.Decimal(0)))
}

/** "2026-11-28" -> Date em UTC meia-noite (coluna DATE). */
export function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`)
}

/** Date -> "2026-11-28" (usa UTC, pois colunas DATE voltam como meia-noite UTC). */
export function formatDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10)
}

/** Intervalo [início, fim) de um mês "YYYY-MM". */
export function monthRange(month: string): { start: Date; end: Date } {
  const [year, monthIndex] = month.split('-').map(Number) as [number, number]
  const start = new Date(Date.UTC(year, monthIndex - 1, 1))
  const end = new Date(Date.UTC(year, monthIndex, 1))
  return { start, end }
}

/** Mês corrente no formato "YYYY-MM" (fuso de São Paulo). */
export function currentMonth(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).formatToParts(now)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  return `${year}-${month}`
}

/** Data de hoje "YYYY-MM-DD" (fuso de São Paulo). */
export function todayDateOnly(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now)
}

/** Desloca um mês "YYYY-MM" em N meses. */
export function shiftMonth(month: string, delta: number): string {
  const [year, monthIndex] = month.split('-').map(Number) as [number, number]
  const date = new Date(Date.UTC(year, monthIndex - 1 + delta, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

const monthShortLabels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
export function monthShortLabel(month: string): string {
  const index = Number(month.split('-')[1]) - 1
  return monthShortLabels[index] ?? month
}

import { describe, expect, it } from 'vitest'
import { Prisma } from '@prisma/client'
import { formatDateOnly, monthRange, shiftMonth, sumMoney, toNumber } from '../src/shared/money.js'
import { dateOnlySchema, moneySchema } from '../src/shared/schemas.js'
import { escapeCsvCell } from '../src/modules/transactions/transactions.service.js'
import { hashPassword, verifyPassword } from '../src/modules/auth/password.js'
import { generateOpaqueToken, hashToken, signAccessToken, verifyAccessToken } from '../src/modules/auth/token.service.js'

describe('money & date helpers', () => {
  it('sums decimal values without floating-point drift', () => {
    const total = sumMoney([new Prisma.Decimal('0.10'), new Prisma.Decimal('0.20'), 0.3])
    expect(total).toBe(0.6)
    expect(toNumber(new Prisma.Decimal('1234.567'))).toBe(1234.57)
  })

  it('calculates UTC month ranges and shifts across year boundaries', () => {
    const { start, end } = monthRange('2026-12')
    expect(formatDateOnly(start)).toBe('2026-12-01')
    expect(formatDateOnly(end)).toBe('2027-01-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  })

  it('neutralizes CSV formula injection payloads including leading whitespace', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"')
    expect(escapeCsvCell('  =SUM(A1)')).toBe('"\'  =SUM(A1)"')
    expect(escapeCsvCell('+1+1')).toBe('"\'+1+1"')
    expect(escapeCsvCell('Mercado normal')).toBe('"Mercado normal"')
  })

  it('validates moneySchema and rejects empty, non-numeric or rolled-over dates', () => {
    expect(moneySchema.parse('1.234,56')).toBe(1234.56)
    expect(moneySchema.parse('1,234.56')).toBe(1234.56)
    expect(() => moneySchema.parse('')).toThrow()
    expect(() => moneySchema.parse('abc')).toThrow()
    expect(dateOnlySchema.parse('2026-11-28')).toBe('2026-11-28')
    expect(() => dateOnlySchema.parse('2026-02-30')).toThrow()
  })
})

describe('auth crypto primitives', () => {
  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await hashPassword('SenhaForte123')
    expect(hash).toMatch(/^\$argon2id\$/)
    expect(await verifyPassword(hash, 'SenhaForte123')).toBe(true)
    expect(await verifyPassword(hash, 'errada')).toBe(false)
  })

  it('signs and verifies JWT access tokens and rejects tampered tokens', () => {
    const token = signAccessToken({ sub: 'u1', email: 'a@b.com', role: 'USER', sid: 's1' })
    const payload = verifyAccessToken(token)
    expect(payload).toEqual({ sub: 'u1', email: 'a@b.com', role: 'USER', sid: 's1' })

    const tampered = `${token.slice(0, -4)}xxxx`
    expect(() => verifyAccessToken(tampered)).toThrow()
  })

  it('hashes opaque tokens deterministically with SHA-256', () => {
    const raw = generateOpaqueToken()
    expect(raw.length).toBeGreaterThan(32)
    expect(hashToken(raw)).toHaveLength(64)
    expect(hashToken(raw)).toBe(hashToken(raw))
  })
})

import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockPrisma = {
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
  user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  session: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() },
  verificationToken: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  auditLog: { create: vi.fn() },
  transaction: { count: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findFirst: vi.fn() },
  account: { findFirst: vi.fn(), findMany: vi.fn() },
  category: { findFirst: vi.fn(), findMany: vi.fn() },
  budget: { findFirst: vi.fn() },
  notification: { upsert: vi.fn() },
}

vi.mock('../src/config/prisma.js', () => ({ prisma: mockPrisma }))

const { createApp } = await import('../src/app.js')
const { signAccessToken } = await import('../src/modules/auth/token.service.js')

describe('HTTP API contracts & security', () => {
  const app = createApp()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns /health and /ready probes', async () => {
    const health = await request(app).get('/health')
    expect(health.status).toBe(200)
    expect(health.body.status).toBe('ok')
    expect(health.headers['x-request-id']).toBeTruthy()
    expect(health.headers['x-powered-by']).toBeUndefined()

    mockPrisma.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }])
    const ready = await request(app).get('/ready')
    expect(ready.status).toBe(200)
    expect(ready.body).toEqual({ status: 'ready', database: 'ok' })
  })

  it('blocks unauthenticated and revoked-session access to protected routes', async () => {
    const res = await request(app).get('/api/v1/transactions')
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHORIZED')
    expect(res.headers['cache-control']).toBe('no-store')

    const token = signAccessToken({
      sub: '11111111-1111-4111-8111-111111111111',
      email: 'marina@example.com',
      role: 'USER',
      sid: '22222222-2222-4222-8222-222222222222',
    })
    mockPrisma.session.findUnique.mockResolvedValueOnce({
      userId: '11111111-1111-4111-8111-111111111111',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    })

    const revokedRes = await request(app).get('/api/v1/transactions').set('Authorization', `Bearer ${token}`)
    expect(revokedRes.status).toBe(401)
  })

  it('rejects weak passwords on register with 422 validation details', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Marina',
      email: 'marina@example.com',
      password: 'short',
    })
    expect(res.status).toBe(422)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('sets httpOnly refresh cookie on register and revokes family on refresh reuse', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null)
    mockPrisma.$transaction.mockImplementationOnce(async (fn: (tx: typeof mockPrisma) => unknown) => fn(mockPrisma))
    mockPrisma.user.create.mockResolvedValueOnce({
      id: '11111111-1111-4111-8111-111111111111',
      email: 'marina@example.com',
      name: 'Marina',
      role: 'USER',
      theme: 'SYSTEM',
      budgetAlerts: true,
      weeklySummary: false,
      currency: 'BRL',
      locale: 'pt-BR',
      emailVerifiedAt: null,
      createdAt: new Date(),
    })
    mockPrisma.session.create.mockResolvedValueOnce({ id: '22222222-2222-4222-8222-222222222222' })

    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Marina',
      email: 'marina@example.com',
      password: 'Password123',
    })

    expect(res.status).toBe(201)
    expect(res.body.data.accessToken).toBeTypeOf('string')
    const cookies = res.headers['set-cookie']
    expect(Array.isArray(cookies) && cookies.some((c: string) => c.includes('rk_refresh_token=') && c.includes('HttpOnly'))).toBe(true)

    // Simula reuso de um refresh token já rotacionado -> revoga toda a família.
    mockPrisma.session.findUnique.mockResolvedValueOnce({
      id: 'old-sid',
      userId: '11111111-1111-4111-8111-111111111111',
      familyId: 'fam-1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: '11111111-1111-4111-8111-111111111111', email: 'marina@example.com', role: 'USER' },
    })

    const reuseRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', ['rk_refresh_token=stolen-token'])
    expect(reuseRes.status).toBe(401)
    expect(mockPrisma.session.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'fam-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    })
  })

  it('interprets Portuguese smart-entry text including thousands and dot decimals', async () => {
    const token = signAccessToken({
      sub: '11111111-1111-4111-8111-111111111111',
      email: 'marina@example.com',
      role: 'USER',
      sid: '22222222-2222-4222-8222-222222222222',
    })
    mockPrisma.session.findUnique.mockResolvedValue({
      userId: '11111111-1111-4111-8111-111111111111',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    })
    mockPrisma.category.findMany.mockResolvedValue([
      { id: 'cat-1', name: 'Mercado', kind: 'EXPENSE', color: '#C27B36', icon: '◉' },
      { id: 'cat-2', name: 'Moradia', kind: 'EXPENSE', color: '#5975A5', icon: '⌂' },
    ])
    mockPrisma.account.findMany.mockResolvedValue([
      { id: 'acc-1', name: 'Cartão Nubank', type: 'CREDIT_CARD' },
    ])

    const res = await request(app)
      .post('/api/v1/smart-entry/interpret-text')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'gastei 45,90 no mercado ontem no cartão' })

    expect(res.status).toBe(200)
    expect(res.body.data.status).toBe('suggested')
    expect(res.body.data.draft).toMatchObject({
      amount: 45.9,
      kind: 'EXPENSE',
      categoryName: 'Mercado',
      accountName: 'Cartão Nubank',
    })

    const resThousands = await request(app)
      .post('/api/v1/smart-entry/interpret-text')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Paguei 2.150 de aluguel' })

    expect(resThousands.status).toBe(200)
    expect(resThousands.body.data.draft.amount).toBe(2150)
  })
})

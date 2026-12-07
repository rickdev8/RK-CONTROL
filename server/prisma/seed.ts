import { AccountType, NotificationType, PrismaClient, TransactionKind } from '@prisma/client'
import { hashPassword } from '../src/modules/auth/password.js'

const prisma = new PrismaClient()

async function main() {
  const email = 'marina@rkcontrol.dev'
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    console.log('Seed já aplicado para', email)
    return
  }

  const passwordHash = await hashPassword('Marina2026!')

  await prisma.$transaction(
    async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        name: 'Marina Costa',
        passwordHash,
        emailVerifiedAt: new Date(),
      },
    })

    const principal = await tx.account.create({
      data: { userId: user.id, name: 'Conta principal', type: AccountType.CHECKING, initialBalance: 22197.7 },
    })
    const nubank = await tx.account.create({
      data: { userId: user.id, name: 'Cartão Nubank', type: AccountType.CREDIT_CARD, initialBalance: 0 },
    })
    await tx.account.create({
      data: { userId: user.id, name: 'Carteira', type: AccountType.CASH, initialBalance: 180 },
    })

    const expenseCategories = await Promise.all(
      [
        { name: 'Moradia', color: '#5975A5', icon: '⌂', limit: 2500 },
        { name: 'Mercado', color: '#C27B36', icon: '◉', limit: 900 },
        { name: 'Alimentação', color: '#D59A45', icon: '♨', limit: 600 },
        { name: 'Transporte', color: '#68766E', icon: '⌖', limit: 400 },
        { name: 'Assinaturas', color: '#8171A5', icon: '♫', limit: 200 },
        { name: 'Saúde', color: '#C16E66', icon: '+', limit: 350 },
        { name: 'Casa', color: '#5975A5', icon: '⌂', limit: 250 },
      ].map((c) =>
        tx.category.create({
          data: {
            userId: user.id,
            name: c.name,
            kind: TransactionKind.EXPENSE,
            color: c.color,
            icon: c.icon,
            budget: { create: { userId: user.id, limitAmount: c.limit } },
          },
        }),
      ),
    )

    const catByName = new Map(expenseCategories.map((c) => [c.name, c.id]))
    const catRenda = await tx.category.create({
      data: { userId: user.id, name: 'Salário', kind: TransactionKind.INCOME, color: '#167A68', icon: '↑' },
    })
    const catExtra = await tx.category.create({
      data: { userId: user.id, name: 'Renda extra', kind: TransactionKind.INCOME, color: '#4B856A', icon: '↗' },
    })

    await tx.transaction.createMany({
      data: [
        { userId: user.id, accountId: principal.id, categoryId: catRenda.id, kind: 'INCOME', amount: 8450, description: 'Salário', occurredOn: new Date('2026-11-28T00:00:00Z') },
        { userId: user.id, accountId: nubank.id, categoryId: catByName.get('Mercado'), kind: 'EXPENSE', amount: 386.42, description: 'Mercado Pão de Açúcar', occurredOn: new Date('2026-11-27T00:00:00Z') },
        { userId: user.id, accountId: principal.id, categoryId: catByName.get('Moradia'), kind: 'EXPENSE', amount: 2150, description: 'Aluguel', occurredOn: new Date('2026-11-26T00:00:00Z') },
        { userId: user.id, accountId: nubank.id, categoryId: catByName.get('Transporte'), kind: 'EXPENSE', amount: 34.9, description: 'Uber', occurredOn: new Date('2026-11-25T00:00:00Z') },
        { userId: user.id, accountId: nubank.id, categoryId: catByName.get('Assinaturas'), kind: 'EXPENSE', amount: 21.9, description: 'Spotify Premium', occurredOn: new Date('2026-11-24T00:00:00Z'), recurring: true },
        { userId: user.id, accountId: principal.id, categoryId: catExtra.id, kind: 'INCOME', amount: 1200, description: 'Freelance · identidade visual', occurredOn: new Date('2026-11-22T00:00:00Z') },
        { userId: user.id, accountId: nubank.id, categoryId: catByName.get('Alimentação'), kind: 'EXPENSE', amount: 96.5, description: 'Restaurante Mimo', occurredOn: new Date('2026-11-21T00:00:00Z') },
        { userId: user.id, accountId: nubank.id, categoryId: catByName.get('Saúde'), kind: 'EXPENSE', amount: 62.8, description: 'Farmácia São Paulo', occurredOn: new Date('2026-11-19T00:00:00Z') },
        { userId: user.id, accountId: principal.id, categoryId: catByName.get('Casa'), kind: 'EXPENSE', amount: 119.9, description: 'Internet Vivo', occurredOn: new Date('2026-11-18T00:00:00Z'), recurring: true },
      ],
    })

    const g1 = await tx.goal.create({
      data: { userId: user.id, name: 'Viagem para Bahia', targetAmount: 6000, dueDate: new Date('2027-02-01T00:00:00Z') },
    })
    const g2 = await tx.goal.create({
      data: { userId: user.id, name: 'Reserva de emergência', targetAmount: 20000, dueDate: new Date('2027-06-30T00:00:00Z') },
    })
    await tx.goalContribution.createMany({
      data: [
        { goalId: g1.id, userId: user.id, amount: 3250, note: 'Aporte inicial' },
        { goalId: g2.id, userId: user.id, amount: 12800, note: 'Reserva acumulada' },
      ],
    })

    await tx.notification.createMany({
      data: [
        {
          userId: user.id,
          type: NotificationType.GOAL_PROGRESS,
          title: 'Viagem para Bahia',
          body: 'Você chegou a 54% da meta. Faltam R$ 2.750 para o objetivo.',
          dedupeKey: `goal:${g1.id}:50`,
        },
        {
          userId: user.id,
          type: NotificationType.BUDGET_ALERT,
          title: 'Orçamento de Moradia',
          body: 'Você já usou 86% do limite mensal de Moradia.',
          dedupeKey: 'seed:budget:moradia:2026-11:80',
        },
      ],
    })
  },
  { maxWait: 10_000, timeout: 30_000 },
  )

  console.log('Seed aplicado com sucesso:', email)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())

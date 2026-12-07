import { createHash } from 'node:crypto'
import { TransactionKind } from '@prisma/client'
import { prisma } from '../../config/prisma.js'
import { currentMonth, formatDateOnly, monthRange, shiftMonth, toNumber } from '../../shared/money.js'
import { getDashboard, getMonthlyReport } from '../dashboard/dashboard.service.js'
import { listBudgets } from '../budgets/budgets.service.js'
import { listGoals } from '../goals/goals.service.js'
import { callEmbeddings, cosineSimilarity } from './llm.client.js'

export type FinancialContext = {
  month: string
  balance: number
  monthIncome: number
  monthExpense: number
  monthNet: number
  savingsRate: number
  avgLast3MonthsExpense: number
  healthScore: number
  budgets: Array<{ category: string; spent: number; limit: number; percent: number }>
  goals: Array<{ name: string; saved: number; target: number; percent: number; dueDate: string | null }>
  recurringExpenses: Array<{ description: string; amount: number; category: string }>
  monthlyFlow: Array<{ month: string; label: string; entradas: number; saidas: number; saldo: number }>
  recentTransactions: Array<{
    date: string
    kind: 'INCOME' | 'EXPENSE'
    amount: number
    description: string
    category: string
    account: string
  }>
  dataHash: string
}

/** Calcula o Índice de Saúde Financeira (0–100) a partir dos dados reais do banco. */
function computeHealthScore(params: {
  monthIncome: number
  monthExpense: number
  balance: number
  savingsRate: number
  budgetsOverLimit: number
  totalBudgets: number
  positiveMonths: number
  totalMonths: number
}): number {
  // 1. Equilíbrio mensal (até 40 pts)
  const netRatio = params.monthIncome > 0 ? (params.monthIncome - params.monthExpense) / params.monthIncome : 0
  const balancePoints = Math.max(0, Math.min(40, Math.round((netRatio + 0.1) * 100)))

  // 2. Reserva / colchão de liquidez em meses de despesa (até 35 pts)
  const avgExpense = Math.max(params.monthExpense, 500)
  const monthsCovered = Math.max(0, params.balance / avgExpense)
  const reservePoints = Math.min(35, Math.round((monthsCovered / 6) * 35))

  // 3. Consistência de economia + respeito a orçamentos (até 25 pts)
  const consistencyRatio = params.totalMonths > 0 ? params.positiveMonths / params.totalMonths : 0.5
  const budgetPenalty = params.totalBudgets > 0 ? (params.budgetsOverLimit / params.totalBudgets) * 10 : 0
  const consistencyPoints = Math.max(0, Math.min(25, Math.round(consistencyRatio * 25 - budgetPenalty)))

  return Math.max(0, Math.min(100, balancePoints + reservePoints + consistencyPoints))
}

export async function buildFinancialContext(userId: string): Promise<FinancialContext> {
  const month = currentMonth()
  const [dashboard, budgets, goals, monthlyFlow, recentRows, recurringRows, txFingerprint] = await Promise.all([
    getDashboard(userId, month),
    listBudgets(userId, month),
    listGoals(userId),
    getMonthlyReport(userId, 6, month),
    prisma.transaction.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
      take: 25,
      select: {
        occurredOn: true,
        kind: true,
        amount: true,
        description: true,
        category: { select: { name: true } },
        account: { select: { name: true } },
      },
    }),
    prisma.transaction.findMany({
      where: { userId, deletedAt: null, kind: TransactionKind.EXPENSE, recurring: true },
      orderBy: { amount: 'desc' },
      take: 10,
      select: { description: true, amount: true, category: { select: { name: true } } },
    }),
    prisma.transaction.aggregate({
      where: { userId, deletedAt: null },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
  ])

  const last3 = monthlyFlow.slice(-4, -1)
  const avgLast3MonthsExpense =
    last3.length > 0 ? Math.round((last3.reduce((s, m) => s + m.saidas, 0) / last3.length) * 100) / 100 : 0

  const positiveMonths = monthlyFlow.filter((m) => m.entradas > 0 && m.entradas >= m.saidas).length
  const budgetsOverLimit = budgets.filter((b) => b.percent >= 100).length

  const healthScore = computeHealthScore({
    monthIncome: dashboard.monthIncome,
    monthExpense: dashboard.monthExpense,
    balance: dashboard.balance,
    savingsRate: dashboard.savingsRate,
    budgetsOverLimit,
    totalBudgets: budgets.length,
    positiveMonths,
    totalMonths: monthlyFlow.filter((m) => m.entradas > 0 || m.saidas > 0).length,
  })

  const dataHash = createHash('sha256')
    .update(
      JSON.stringify({
        month,
        txCount: txFingerprint._count._all,
        txMax: txFingerprint._max.updatedAt?.toISOString() ?? null,
        budgets: budgets.map((b) => `${b.id}:${b.limit}`),
        goals: goals.map((g) => `${g.id}:${g.saved}:${g.target}`),
      }),
    )
    .digest('hex')

  return {
    month,
    balance: dashboard.balance,
    monthIncome: dashboard.monthIncome,
    monthExpense: dashboard.monthExpense,
    monthNet: dashboard.monthNet,
    savingsRate: dashboard.savingsRate,
    avgLast3MonthsExpense,
    healthScore,
    budgets: budgets.map((b) => ({ category: b.category, spent: b.spent, limit: b.limit, percent: b.percent })),
    goals: goals.map((g) => ({ name: g.name, saved: g.saved, target: g.target, percent: g.percent, dueDate: g.dueDate })),
    recurringExpenses: recurringRows.map((r) => ({
      description: r.description,
      amount: toNumber(r.amount),
      category: r.category?.name ?? 'Sem categoria',
    })),
    monthlyFlow,
    recentTransactions: recentRows.map((t) => ({
      date: formatDateOnly(t.occurredOn),
      kind: t.kind,
      amount: toNumber(t.amount),
      description: t.description,
      category: t.category?.name ?? 'Sem categoria',
      account: t.account.name,
    })),
    dataHash,
  }
}

const SEMANTIC_SYNONYMS: string[][] = [
  ['comida', 'alimentacao', 'mercado', 'supermercado', 'restaurante', 'lanche', 'delivery', 'ifood', 'almoco', 'jantar', 'cafe', 'padaria', 'refeicao'],
  ['viagem', 'transporte', 'uber', 'taxi', 'onibus', 'metro', 'passagem', 'voo', 'hotel', 'hospedagem', 'combustivel', 'gasolina', 'estacionamento', 'pedagio'],
  ['casa', 'moradia', 'aluguel', 'condominio', 'luz', 'energia', 'agua', 'internet', 'gas', 'iptu', 'reforma', 'manutencao'],
  ['saude', 'farmacia', 'remedio', 'medico', 'consulta', 'exame', 'hospital', 'dentista', 'terapia', 'academia'],
  ['lazer', 'assinatura', 'assinaturas', 'streaming', 'spotify', 'netflix', 'cinema', 'jogo', 'entretenimento', 'bar'],
  ['salario', 'renda', 'freelance', 'freela', 'pix', 'pagamento', 'bonus', 'reembolso'],
]

function expandSemanticTerms(terms: string[]): string[] {
  const expanded = new Set(terms)
  for (const term of terms) {
    for (const group of SEMANTIC_SYNONYMS) {
      if (group.some((item) => item.includes(term) || term.includes(item))) {
        for (const related of group) expanded.add(related)
      }
    }
  }
  return Array.from(expanded)
}

/** Busca transações específicas no banco usando sinônimos semânticos + embeddings (quando disponível). */
export async function searchRelevantTransactions(userId: string, question: string) {
  const normalized = question
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

  const monthNames: Array<[string, number]> = [
    ['janeiro', 1], ['fevereiro', 2], ['marco', 3], ['abril', 4],
    ['maio', 5], ['junho', 6], ['julho', 7], ['agosto', 8],
    ['setembro', 9], ['outubro', 10], ['novembro', 11], ['dezembro', 12],
  ]

  const currentYm = currentMonth()
  const currentYear = Number(currentYm.split('-')[0])
  const mentionedMonth = monthNames.find(([name]) => normalized.includes(name))
  const asksCurrentMonth = /\b(esse mes|este mes|neste mes|mes atual|agora)\b/.test(normalized)
  const asksLastMonth = /\b(mes passado|ultimo mes)\b/.test(normalized)
  const targetYm = mentionedMonth
    ? `${currentYear}-${String(mentionedMonth[1]).padStart(2, '0')}`
    : asksCurrentMonth
      ? currentYm
      : asksLastMonth
        ? shiftMonth(currentYm, -1)
        : undefined

  const stopWords = new Set([
    'quanto', 'gastei', 'gasto', 'gastos', 'recebi', 'com', 'para', 'sobre', 'quais',
    'minhas', 'meus', 'onde', 'como', 'posso', 'neste', 'esse', 'este', 'essa', 'mes',
    'que', 'qual', 'foi', 'foram', 'uma', 'uns', 'das', 'dos', 'pelo', 'pela', 'atual',
  ])
  const baseKeywords = normalized
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w) && !monthNames.some(([m]) => m === w))
    .slice(0, 6)

  const expandedKeywords = expandSemanticTerms(baseKeywords)

  // Só consulta `/v1/embeddings` se os sinônimos diretos não bateram em nenhuma categoria do usuário (economiza ~1.5s).
  const userCategories = await prisma.category.findMany({
    where: { userId, archivedAt: null },
    select: { id: true, name: true },
  })
  const directCategoryHit = userCategories.some((c) => {
    const catNorm = c.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
    return expandedKeywords.some((kw) => catNorm.includes(kw) || kw.includes(catNorm))
  })
  let semanticCategoryIds: string[] = []
  if (!directCategoryHit && userCategories.length > 0 && baseKeywords.length > 0) {
    const vectors = await callEmbeddings([question, ...userCategories.map((c) => c.name)], 2500)
    const qVec = vectors?.[0]
    if (qVec) {
      semanticCategoryIds = userCategories
        .map((c, idx) => {
          const cVec = vectors[idx + 1]
          return { id: c.id, score: cVec ? cosineSimilarity(qVec, cVec) : 0 }
        })
        .filter((item) => item.score >= 0.72)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((item) => item.id)
    }
  }

  const range = targetYm ? monthRange(targetYm) : monthRange(shiftMonth(currentYm, -5))

  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      deletedAt: null,
      occurredOn: targetYm ? { gte: range.start, lt: range.end } : { gte: range.start },
      ...(expandedKeywords.length > 0 || semanticCategoryIds.length > 0
        ? {
            OR: [
              ...(semanticCategoryIds.length > 0 ? [{ categoryId: { in: semanticCategoryIds } }] : []),
              ...expandedKeywords.flatMap((kw) => [
                { description: { contains: kw, mode: 'insensitive' as const } },
                { category: { name: { contains: kw, mode: 'insensitive' as const } } },
                { account: { name: { contains: kw, mode: 'insensitive' as const } } },
              ]),
            ],
          }
        : {}),
    },
    orderBy: { occurredOn: 'desc' },
    take: 40,
    select: {
      occurredOn: true,
      kind: true,
      amount: true,
      description: true,
      category: { select: { name: true } },
      account: { select: { name: true } },
    },
  })

  return {
    targetMonth: targetYm ?? null,
    keywords: baseKeywords,
    expandedKeywords: expandedKeywords.slice(0, 15),
    matches: rows.map((r) => ({
      date: formatDateOnly(r.occurredOn),
      kind: r.kind,
      amount: toNumber(r.amount),
      description: r.description,
      category: r.category?.name ?? 'Sem categoria',
      account: r.account.name,
    })),
  }
}

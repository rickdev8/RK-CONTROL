import { apiBaseUrl, apiFetch, getAccessToken } from '@/lib/api/client'
import type {
  Account,
  AppNotification,
  Budget,
  Category,
  Goal,
  MonthlyFlow,
  Transaction,
  TransactionKind,
} from '@/lib/types'

type BackendAccount = {
  id: string
  name: string
  type: 'CHECKING' | 'SAVINGS' | 'CREDIT_CARD' | 'CASH' | 'INVESTMENT'
  currentBalance: number
}

type BackendCategory = {
  id: string
  name: string
  kind: 'INCOME' | 'EXPENSE'
  color: string
  icon: string
  budget: number
}

type BackendTransaction = {
  id: string
  kind: 'INCOME' | 'EXPENSE'
  amount: number
  description: string
  notes?: string | null
  occurredOn: string
  origin: 'MANUAL' | 'AI' | 'IMPORT'
  sourceText?: string | null
  sourceImageName?: string | null
  recurring?: boolean
  account: { id: string; name: string }
  category: { id: string; name: string; color: string; icon: string } | null
}

type BackendBudget = {
  id: string
  categoryId: string
  category: string
  color: string
  icon: string
  limit: number
  spent: number
  alertAt: number
}

type BackendDashboard = {
  month: string
  balance: number
  monthIncome: number
  monthExpense: number
  monthNet: number
  prevMonthIncome: number
  prevMonthExpense: number
  savingsRate: number
  unreadNotifications: number
  categoryBreakdown: Array<{
    categoryId: string | null
    category: string
    color: string
    icon: string
    spent: number
    limit: number
  }>
  recentTransactions: BackendTransaction[]
}

const accountKindMap: Record<BackendAccount['type'], Account['kind']> = {
  CHECKING: 'Conta corrente',
  SAVINGS: 'Poupança',
  CREDIT_CARD: 'Cartão de crédito',
  CASH: 'Dinheiro',
  INVESTMENT: 'Investimento',
}

function mapTransaction(row: BackendTransaction): Transaction {
  const kind: TransactionKind = row.kind === 'INCOME' ? 'income' : 'expense'
  return {
    id: row.id,
    description: row.description,
    category: row.category?.name ?? 'Sem categoria',
    categoryId: row.category?.id ?? null,
    categoryColor: row.category?.color ?? (kind === 'income' ? '#167A68' : '#68766E'),
    categoryIcon: row.category?.icon ?? (kind === 'income' ? '↑' : '•'),
    account: row.account.name,
    accountId: row.account.id,
    date: row.occurredOn,
    amount: row.amount,
    kind,
    recurring: row.recurring,
    origin: row.origin === 'AI' ? 'ai' : 'manual',
    originalSource: row.sourceImageName
      ? { kind: 'image', imageName: row.sourceImageName }
      : row.sourceText
        ? { kind: 'text', text: row.sourceText }
        : undefined,
  }
}

export type PageMeta = {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export async function loadWorkspaceData(month?: string) {
  const monthQuery = month ? `?month=${encodeURIComponent(month)}` : ''

  const [accountsRaw, categoriesRaw, txPage, budgetsRaw, goalsRaw, reportsRaw, notificationsPage, dashboardRaw] =
    await Promise.all([
      apiFetch<BackendAccount[]>('/accounts'),
      apiFetch<BackendCategory[]>('/categories'),
      apiFetch<{ items: BackendTransaction[]; meta: PageMeta }>('/transactions?page=1&pageSize=10'),
      apiFetch<BackendBudget[]>(`/budgets${monthQuery}`),
      apiFetch<Goal[]>('/goals'),
      apiFetch<Array<{ month: string; label: string; entradas: number; saidas: number }>>('/reports?months=6'),
      apiFetch<{ items: AppNotification[]; unreadCount: number }>('/notifications?page=1&pageSize=20'),
      apiFetch<BackendDashboard>(`/dashboard${monthQuery}`),
    ])

  const accounts: Account[] = accountsRaw.map((a) => ({
    id: a.id,
    name: a.name,
    kind: accountKindMap[a.type],
    balance: a.currentBalance,
  }))

  const mapCategory = (c: BackendCategory): Category => ({
    id: c.id,
    name: c.name,
    kind: c.kind === 'INCOME' ? 'income' : 'expense',
    color: c.color,
    icon: c.icon,
    budget: c.budget,
  })

  const expenseCategories = categoriesRaw.filter((c) => c.kind === 'EXPENSE').map(mapCategory)
  const incomeCategories = categoriesRaw.filter((c) => c.kind === 'INCOME').map(mapCategory)

  const budgets: Budget[] = budgetsRaw.map((b) => ({
    id: b.id,
    categoryId: b.categoryId,
    category: b.category,
    spent: b.spent,
    limit: b.limit,
    color: b.color,
    icon: b.icon,
    alertAt: b.alertAt,
  }))

  const monthlyFlow: MonthlyFlow[] = reportsRaw.map((r) => ({
    month: r.label,
    entradas: r.entradas,
    saidas: r.saidas,
  }))

  return {
    accounts,
    expenseCategories,
    incomeCategories,
    transactions: txPage.items.map(mapTransaction),
    transactionsMeta: txPage.meta,
    budgets,
    goals: goalsRaw,
    monthlyFlow,
    notifications: notificationsPage.items,
    unreadNotifications: notificationsPage.unreadCount,
    dashboard: {
      balance: dashboardRaw.balance,
      monthIncome: dashboardRaw.monthIncome,
      monthExpense: dashboardRaw.monthExpense,
      savingsRate: dashboardRaw.savingsRate,
    },
  }
}

export async function fetchTransactionsPage(params: {
  page: number
  pageSize?: number
  search?: string
  kind?: 'INCOME' | 'EXPENSE'
  categoryId?: string
  accountId?: string
  dateFrom?: string
  dateTo?: string
  minAmount?: string
  maxAmount?: string
  sort?: string
}): Promise<{ items: Transaction[]; meta: PageMeta }> {
  const qs = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize ?? 10) })
  if (params.search) qs.set('search', params.search)
  if (params.kind) qs.set('kind', params.kind)
  if (params.categoryId) qs.set('categoryId', params.categoryId)
  if (params.accountId) qs.set('accountId', params.accountId)
  if (params.dateFrom) qs.set('dateFrom', params.dateFrom)
  if (params.dateTo) qs.set('dateTo', params.dateTo)
  if (params.minAmount) qs.set('minAmount', params.minAmount)
  if (params.maxAmount) qs.set('maxAmount', params.maxAmount)
  if (params.sort && params.sort !== 'normal') qs.set('sort', params.sort)

  const res = await apiFetch<{ items: BackendTransaction[]; meta: PageMeta }>(`/transactions?${qs.toString()}`)
  return { items: res.items.map(mapTransaction), meta: res.meta }
}

export async function fetchCategoriesPage(page: number, pageSize = 10): Promise<{ items: Category[]; meta: PageMeta }> {
  const res = await apiFetch<{ items: BackendCategory[]; meta: PageMeta }>(
    `/categories?kind=EXPENSE&page=${page}&pageSize=${pageSize}`,
  )
  return {
    items: res.items.map((c) => ({
      id: c.id,
      name: c.name,
      kind: 'expense',
      color: c.color,
      icon: c.icon,
      budget: c.budget,
    })),
    meta: res.meta,
  }
}

export async function createTransactionApi(payload: {
  accountId: string
  categoryId?: string | null
  kind: TransactionKind
  amount: number
  description: string
  occurredOn: string
  origin?: 'ai' | 'manual'
  sourceText?: string
  sourceImageName?: string
}): Promise<Transaction> {
  const row = await apiFetch<BackendTransaction>('/transactions', {
    method: 'POST',
    body: JSON.stringify({
      accountId: payload.accountId,
      categoryId: payload.categoryId ?? null,
      kind: payload.kind === 'income' ? 'INCOME' : 'EXPENSE',
      amount: payload.amount,
      description: payload.description,
      occurredOn: payload.occurredOn,
      origin: payload.origin === 'ai' ? 'AI' : 'MANUAL',
      ...(payload.sourceText ? { sourceText: payload.sourceText } : {}),
      ...(payload.sourceImageName ? { sourceImageName: payload.sourceImageName } : {}),
    }),
  })
  return mapTransaction(row)
}

export async function createCategoryApi(payload: {
  name: string
  color: string
  budgetLimit?: number
  kind?: TransactionKind
}): Promise<Category> {
  const row = await apiFetch<BackendCategory>('/categories', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name,
      color: payload.color,
      kind: payload.kind === 'income' ? 'INCOME' : 'EXPENSE',
      ...(payload.budgetLimit && payload.budgetLimit > 0 ? { budgetLimit: payload.budgetLimit } : {}),
    }),
  })
  return {
    id: row.id,
    name: row.name,
    kind: row.kind === 'INCOME' ? 'income' : 'expense',
    color: row.color,
    icon: row.icon,
    budget: row.budget,
  }
}

export async function upsertBudgetApi(categoryId: string, limitAmount: number): Promise<void> {
  await apiFetch('/budgets', {
    method: 'POST',
    body: JSON.stringify({ categoryId, limitAmount }),
  })
}

export async function updateBudgetApi(id: string, limitAmount: number): Promise<void> {
  await apiFetch(`/budgets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ limitAmount }),
  })
}

export async function deleteBudgetApi(id: string): Promise<void> {
  await apiFetch(`/budgets/${id}`, { method: 'DELETE' })
}

export async function contributeToGoalApi(goalId: string, amount: number): Promise<void> {
  await apiFetch(`/goals/${goalId}/contributions`, {
    method: 'POST',
    body: JSON.stringify({ amount }),
  })
}

export async function markAllNotificationsReadApi(): Promise<void> {
  await apiFetch('/notifications/read-all', { method: 'POST' })
}

export async function markNotificationReadApi(id: string): Promise<void> {
  await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' })
}

export type InsightItemView = {
  id: string
  kind: 'saving' | 'attention' | 'positive'
  title: string
  description: string
  amount?: number
  feedback: 'helpful' | 'not_helpful' | null
}

export type InsightsPayload = {
  headline: string
  summary: string
  healthScore: number
  source: 'llm' | 'cached' | 'deterministic'
  insights: InsightItemView[]
}

export async function fetchInsightsApi(forceRefresh = false): Promise<InsightsPayload> {
  return apiFetch<InsightsPayload>(forceRefresh ? '/insights/refresh' : '/insights', {
    method: forceRefresh ? 'POST' : 'GET',
  })
}

export async function sendInsightFeedbackApi(id: string, feedback: 'helpful' | 'not_helpful'): Promise<void> {
  await apiFetch<void>(`/insights/${id}/feedback`, {
    method: 'POST',
    body: JSON.stringify({ feedback }),
  })
}

export async function askInsightsQuestionApi(question: string): Promise<{ answer: string; source: 'llm' | 'deterministic' }> {
  return apiFetch<{ answer: string; source: 'llm' | 'deterministic' }>('/insights/ask', {
    method: 'POST',
    body: JSON.stringify({ question }),
  })
}

export async function downloadTransactionsCsv(params?: Record<string, string>) {
  const qs = params ? `?${new URLSearchParams(params).toString()}` : ''
  const token = getAccessToken()
  const response = await fetch(`${apiBaseUrl()}/transactions/export${qs}`, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!response.ok) throw new Error('Falha ao exportar CSV')
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'rk-control-transacoes.csv'
  link.click()
  URL.revokeObjectURL(url)
}

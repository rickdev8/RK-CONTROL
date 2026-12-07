export type TransactionKind = 'income' | 'expense'
export type SmartEntryMode = 'write' | 'receipt' | 'bank-message'
export type SmartEntryField = 'amount' | 'kind' | 'category' | 'date' | 'account' | 'description'
export type ConfidenceLevel = 'high' | 'medium' | 'low'
export type TransactionSource = { kind: 'text' | 'image'; text?: string; imageName?: string; imageDataUrl?: string }
export type Transaction = {
  id: string
  description: string
  category: string
  categoryId?: string | null
  categoryColor: string
  categoryIcon: string
  account: string
  accountId?: string
  date: string
  amount: number
  kind: TransactionKind
  recurring?: boolean
  installment?: string
  origin?: 'ai' | 'manual'
  originalSource?: TransactionSource
}
export type Category = {
  id: string
  name: string
  kind?: TransactionKind
  color: string
  icon: string
  budget: number
}
export type Account = {
  id: string
  name: string
  kind: 'Conta corrente' | 'Cartão de crédito' | 'Dinheiro' | 'Poupança' | 'Investimento'
  balance: number
}
export type Budget = {
  id?: string
  categoryId?: string
  category: string
  spent: number
  limit: number
  color: string
  icon: string
  alertAt?: number
}
export type Goal = {
  id: string
  name: string
  saved: number
  target: number
  dueDate: string | null
  completedAt?: string | null
}
export type Insight = { id: string; title: string; description: string; amount?: number; kind: 'saving' | 'attention' | 'positive' }
export type MonthlyFlow = { month: string; label?: string; entradas: number; saidas: number }
export type AppNotification = {
  id: string
  type: 'BUDGET_ALERT' | 'GOAL_PROGRESS' | 'INSIGHT' | 'SECURITY' | 'SYSTEM'
  title: string
  body: string
  readAt: string | null
  createdAt: string
}
export type SmartEntryDraft = Omit<Transaction, 'id' | 'origin' | 'originalSource'>
export type SmartEntrySuggestion = {
  status: 'suggested'
  draft: SmartEntryDraft
  confidence: Record<SmartEntryField, ConfidenceLevel>
  sourceText?: string
  imageName?: string
}
export type SmartEntryResponse = SmartEntrySuggestion | { status: 'needs-detail'; message: string } | { status: 'image-error'; message: string }

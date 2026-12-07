import type { Account, Budget, Category, Goal, Insight, MonthlyFlow, Transaction } from '../types'

export const transactions: Transaction[] = [
  { id: 't1', description: 'Salário', category: 'Renda', categoryColor: '#167A68', categoryIcon: '↑', account: 'Conta principal', date: '2026-11-28', amount: 8450, kind: 'income' },
  { id: 't2', description: 'Mercado Pão de Açúcar', category: 'Mercado', categoryColor: '#C27B36', categoryIcon: '◉', account: 'Cartão Nubank', date: '2026-11-27', amount: 386.42, kind: 'expense' },
  { id: 't3', description: 'Aluguel', category: 'Moradia', categoryColor: '#5975A5', categoryIcon: '⌂', account: 'Conta principal', date: '2026-11-26', amount: 2150, kind: 'expense' },
  { id: 't4', description: 'Uber', category: 'Transporte', categoryColor: '#68766E', categoryIcon: '⌁', account: 'Cartão Nubank', date: '2026-11-25', amount: 34.9, kind: 'expense' },
  { id: 't5', description: 'Spotify Premium', category: 'Assinaturas', categoryColor: '#8171A5', categoryIcon: '♫', account: 'Cartão Nubank', date: '2026-11-24', amount: 21.9, kind: 'expense', recurring: true },
  { id: 't6', description: 'Freelance · identidade visual', category: 'Renda extra', categoryColor: '#167A68', categoryIcon: '↗', account: 'Conta principal', date: '2026-11-22', amount: 1200, kind: 'income' },
  { id: 't7', description: 'Restaurante Mimo', category: 'Alimentação', categoryColor: '#D59A45', categoryIcon: '♨', account: 'Cartão Nubank', date: '2026-11-21', amount: 96.5, kind: 'expense' },
  { id: 't8', description: 'Farmácia São Paulo', category: 'Saúde', categoryColor: '#C16E66', categoryIcon: '+', account: 'Cartão Nubank', date: '2026-11-19', amount: 62.8, kind: 'expense' },
  { id: 't9', description: 'Internet Vivo', category: 'Casa', categoryColor: '#5975A5', categoryIcon: '⌂', account: 'Conta principal', date: '2026-11-18', amount: 119.9, kind: 'expense', recurring: true },
]
export const categories: Category[] = [
  { id: 'c1', name: 'Moradia', color: '#5975A5', icon: '⌂', budget: 2500 },
  { id: 'c2', name: 'Mercado', color: '#C27B36', icon: '◉', budget: 900 },
  { id: 'c3', name: 'Alimentação', color: '#D59A45', icon: '♨', budget: 600 },
  { id: 'c4', name: 'Transporte', color: '#68766E', icon: '⌁', budget: 400 },
  { id: 'c5', name: 'Assinaturas', color: '#8171A5', icon: '♫', budget: 200 },
  { id: 'c6', name: 'Saúde', color: '#C16E66', icon: '+', budget: 350 },
  { id: 'c7', name: 'Casa', color: '#5975A5', icon: '⌂', budget: 250 },
]
export const incomeCategories: Category[] = [
  { id: 'income-salary', name: 'Salário', color: '#167A68', icon: '↑', budget: 0 },
  { id: 'income-pix', name: 'Pix', color: '#347D72', icon: '↗', budget: 0 },
  { id: 'income-donation', name: 'Doação', color: '#6C8F78', icon: '♡', budget: 0 },
  { id: 'income-extra', name: 'Renda extra', color: '#4B856A', icon: '↗', budget: 0 },
  { id: 'income-refund', name: 'Reembolso', color: '#688674', icon: '↩', budget: 0 },
]
export const accounts: Account[] = [
  { id: 'a1', name: 'Conta principal', kind: 'Conta corrente', balance: 6840.32 },
  { id: 'a2', name: 'Cartão Nubank', kind: 'Cartão de crédito', balance: -1248.71 },
  { id: 'a3', name: 'Carteira', kind: 'Dinheiro', balance: 180 },
]
export const budgets: Budget[] = [
  { category: 'Moradia', spent: 2150, limit: 2500, color: '#5975A5', icon: '⌂' },
  { category: 'Mercado', spent: 386.42, limit: 900, color: '#C27B36', icon: '◉' },
  { category: 'Alimentação', spent: 96.5, limit: 600, color: '#D59A45', icon: '♨' },
  { category: 'Transporte', spent: 34.9, limit: 400, color: '#68766E', icon: '⌁' },
  { category: 'Assinaturas', spent: 21.9, limit: 200, color: '#8171A5', icon: '♫' },
  { category: 'Saúde', spent: 62.8, limit: 350, color: '#C16E66', icon: '+' },
  { category: 'Casa', spent: 119.9, limit: 250, color: '#5975A5', icon: '⌂' },
]
export const goals: Goal[] = [
  { id: 'g1', name: 'Viagem para Bahia', saved: 3250, target: 6000, dueDate: '2027-02-01' },
  { id: 'g2', name: 'Reserva de emergência', saved: 12800, target: 20000, dueDate: '2027-06-30' },
]
export const insights: Insight[] = [
  { id: 'i1', title: 'Delivery acima do seu ritmo', description: 'Seus pedidos cresceram 38% em relação à média. Voltando ao padrão, você pode guardar esse valor para uma meta.', amount: 214, kind: 'saving' },
  { id: 'i2', title: 'Uma assinatura sem uso', description: 'O serviço de streaming não aparece no seu uso há 3 meses. Vale conferir se ainda faz sentido manter.', amount: 39.9, kind: 'attention' },
  { id: 'i3', title: 'Boa sequência de economia', description: 'Você guardou 12% da sua renda nos últimos 3 meses — 4 pontos acima do seu objetivo.', kind: 'positive' },
]
export const monthlyFlow: MonthlyFlow[] = [
  { month: 'Jun', entradas: 7800, saidas: 5240 }, { month: 'Jul', entradas: 9100, saidas: 6120 },
  { month: 'Ago', entradas: 8450, saidas: 5480 }, { month: 'Set', entradas: 9650, saidas: 6840 },
  { month: 'Out', entradas: 8450, saidas: 5930 }, { month: 'Nov', entradas: 9650, saidas: 2872.42 },
]

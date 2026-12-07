'use client'

import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { Transaction } from '@/lib/types'
import './shared.css'

export function Spinner({ size = 15 }: { size?: number }) {
  return <LoaderCircle size={size} className="rk-spin" aria-hidden="true" />
}

export function Skeleton({ width = '100%', height = 12, radius = 6 }: { width?: string | number; height?: number; radius?: number }) {
  return <span className="rk-skeleton" style={{ width, height, borderRadius: radius }} aria-hidden="true" />
}

export type Section = 'Visão geral' | 'Transações' | 'Insights de IA' | 'Orçamentos e metas' | 'Relatórios' | 'Categorias' | 'Notificações' | 'Configurações'
export type TransactionSort = 'normal' | 'highest-income' | 'lowest-income' | 'highest-expense' | 'lowest-expense' | 'recent' | 'oldest'

export const brl = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
export const dateLabel = (value: string) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(new Date(`${value}T12:00:00`))
export const reportMonths = [
  { value: '2026-06', label: 'Junho de 2026' }, { value: '2026-07', label: 'Julho de 2026' }, { value: '2026-08', label: 'Agosto de 2026' },
  { value: '2026-09', label: 'Setembro de 2026' }, { value: '2026-10', label: 'Outubro de 2026' }, { value: '2026-11', label: 'Novembro de 2026' },
]

export function PageHeading({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="page-heading">
      <div><h1>{title}</h1><p>{description}</p></div>
      {action}
    </div>
  )
}

export function SummaryMetric({ label, amount, icon, trend, positive }: { label: string; amount: number; icon: React.ReactNode; trend: string; positive?: boolean }) {
  return (
    <div className="summary-metric">
      <span className="metric-icon">{icon}</span>
      <div className="metric-title">{label}</div>
      <div className="metric-bottom">
        <strong>{brl(amount)}</strong>
        <span className={positive === undefined ? 'trend-neutral' : positive ? 'trend-up' : 'trend-down'}>{trend}</span>
      </div>
    </div>
  )
}

export function TransactionList({ items }: { items: Transaction[] }) {
  const [expandedOrigin, setExpandedOrigin] = useState<string | null>(null)
  return (
    <div className="transaction-list">
      {items.map((item) => (
        <div className="transaction-list-item" key={item.id}>
          <div className="transaction-row">
            <div className="transaction-icon" style={{ color: item.categoryColor, backgroundColor: `${item.categoryColor}18` }}>{item.categoryIcon}</div>
            <div className="transaction-copy">
              <strong>{item.description}</strong>
              <span>{item.category} <i>·</i> {dateLabel(item.date)}</span>
              {item.origin === 'ai' && (
                <button className="origin-label" onClick={() => setExpandedOrigin(expandedOrigin === item.id ? null : item.id)}>
                  {expandedOrigin === item.id ? 'Ocultar origem' : 'criada com IA · Ver origem'}
                </button>
              )}
            </div>
            <div className={`transaction-amount ${item.kind}`}>
              <strong>{item.kind === 'income' ? '+' : '−'}{brl(item.amount)}</strong>
              <span>{item.account}</span>
            </div>
          </div>
          {expandedOrigin === item.id && item.originalSource && (
            <div className="origin-preview">
              {item.originalSource.kind === 'image' && item.originalSource.imageDataUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={item.originalSource.imageDataUrl} alt="Comprovante original da transação" />
                : <p>{item.originalSource.text || item.originalSource.imageName}</p>}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

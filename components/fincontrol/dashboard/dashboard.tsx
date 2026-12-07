'use client'

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownLeft, ArrowUpRight, ChevronDown, CircleHelp, Gauge, MoreHorizontal, Plus, Sparkles, TrendingUp, Wallet } from 'lucide-react'
import type { Budget, MonthlyFlow, Transaction } from '@/lib/types'
import type { InsightsPayload } from '@/lib/services/finance'
import { brl, PageHeading, SummaryMetric, TransactionList } from '@/components/fincontrol/shared/shared'
import type { Section } from '@/components/fincontrol/shared/shared'
import './dashboard.css'

type Props = {
  userName: string
  items: Transaction[]
  monthlyFlow: MonthlyFlow[]
  totalIncome: number
  totalExpense: number
  balance: number
  savingsRate: number
  budgetItems: Budget[]
  insightsData: InsightsPayload | null
  onNavigate: (section: Section) => void
  onAdd: () => void
}

export function Dashboard({
  userName,
  items,
  monthlyFlow,
  totalIncome,
  totalExpense,
  balance,
  savingsRate,
  budgetItems,
  insightsData,
  onNavigate,
  onAdd,
}: Props) {
  const firstName = userName.split(' ')[0] || 'você'
  const recent = items.slice(0, 5)
  const categoryBreakdown = budgetItems
    .map((budget) => ({
      ...budget,
      spent: budget.spent > 0
        ? budget.spent
        : items.filter((item) => item.kind === 'expense' && item.category === budget.category).reduce((sum, item) => sum + item.amount, 0),
    }))
    .filter((entry) => entry.spent > 0)
  const categoryTotal = categoryBreakdown.reduce((sum, entry) => sum + entry.spent, 0)

  return (
    <>
      <PageHeading
        title={`Bom dia, ${firstName}`}
        description="Aqui está o panorama atualizado do seu dinheiro."
        action={<button className="primary-button desktop-add" onClick={onAdd}><Plus size={17} /> Nova transação</button>}
      />
      <section className="balance-band" aria-label="Saldo do período">
        <div className="balance-main">
          <div className="balance-label"><span className="status-pip" />Saldo total disponível <button type="button" aria-label="Sobre o saldo"><CircleHelp size={14} /></button></div>
          <div className="balance-value">{brl(balance)}</div>
          <div className="balance-note"><span className="balance-change"><TrendingUp size={14} /> {savingsRate}%</span><span>taxa de economia no mês</span></div>
        </div>
        <div className="balance-flow">
          <div className="flow-track"><div className="flow-in" /><div className="flow-out" /></div>
          <div className="flow-legend">
            <span><i className="income-dot" /> Entradas <strong>+{brl(totalIncome)}</strong></span>
            <span><i className="expense-dot" /> Saídas <strong>−{brl(totalExpense)}</strong></span>
          </div>
          <div className="flow-footer"><span>Fluxo líquido do mês</span><strong>{totalIncome - totalExpense >= 0 ? '+' : '−'}{brl(Math.abs(totalIncome - totalExpense))}</strong></div>
        </div>
        <div className="balance-stamp"><span>MÊS</span><strong>ATUAL</strong></div>
      </section>
      <div className="summary-grid">
        <SummaryMetric label="Entradas no mês" amount={totalIncome} icon={<ArrowDownLeft size={16} />} trend="Receitas" positive />
        <SummaryMetric label="Saídas no mês" amount={totalExpense} icon={<ArrowUpRight size={16} />} trend="Despesas" positive={false} />
        <SummaryMetric label="Você economizou" amount={totalIncome - totalExpense} icon={<Wallet size={16} />} trend="Meta: 15% da renda" />
      </div>
      <div className="dashboard-grid">
        <section className="panel chart-panel">
          <div className="panel-heading">
            <div><h2>Entradas e saídas</h2><p>O ritmo do seu dinheiro, mês a mês</p></div>
            <button type="button" className="text-button" onClick={() => onNavigate('Relatórios')}>Ver relatório <span>↗</span></button>
          </div>
          <div className="chart-key"><span><i className="income-dot" /> Entradas</span><span><i className="expense-dot" /> Saídas</span><span className="chart-period">Últimos 6 meses <ChevronDown size={13} /></span></div>
          <div className="flow-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyFlow} margin={{ top: 12, right: 4, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#167A68" stopOpacity={0.17} /><stop offset="95%" stopColor="#167A68" stopOpacity={0} /></linearGradient>
                  <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#D59A45" stopOpacity={0.15} /><stop offset="95%" stopColor="#D59A45" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 5" vertical={false} stroke="var(--line)" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-text)', fontSize: 11, fontFamily: 'var(--font-manrope)' }} dy={10} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-text)', fontSize: 10 }} tickFormatter={(value: number) => `R$${value / 1000}k`} />
                <Tooltip formatter={(value) => brl(Number(value))} contentStyle={{ borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface)', fontSize: 12 }} />
                <Area type="monotone" dataKey="entradas" stroke="#167A68" strokeWidth={2.5} fill="url(#incomeFill)" />
                <Area type="monotone" dataKey="saidas" stroke="#D59A45" strokeWidth={2.5} fill="url(#expenseFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-text-alt">Resumo do gráfico: acompanhamento mensal consolidado a partir das suas transações.</div>
        </section>
        <section className="panel categories-panel">
          <div className="panel-heading">
            <div><h2>Para onde foi</h2><p>Saídas por categoria</p></div>
            <button type="button" className="icon-button subtle" aria-label="Mais opções" onClick={() => onNavigate('Categorias')}><MoreHorizontal size={18} /></button>
          </div>
          <div className="category-total"><strong>{brl(categoryTotal)}</strong><span>total gasto</span></div>
          <div className="category-list">
            {categoryBreakdown.slice(0, 4).map((entry) => (
              <div className="category-row" key={entry.category}>
                <span className="category-icon" style={{ color: entry.color, backgroundColor: `${entry.color}18` }}>{entry.icon}</span>
                <div className="category-details">
                  <div><strong>{entry.category}</strong><span>{brl(entry.spent)}</span></div>
                  <div className="progress-track"><i style={{ width: `${entry.limit > 0 ? Math.min(entry.spent / entry.limit * 100, 100) : 100}%`, backgroundColor: entry.color }} /></div>
                </div>
              </div>
            ))}
          </div>
          <button type="button" className="panel-link" onClick={() => onNavigate('Categorias')}>Ver todas as categorias <span>↗</span></button>
        </section>
      </div>
      <div className="lower-grid">
        <section className="panel transactions-panel">
          <div className="panel-heading">
            <div><h2>Movimentações recentes</h2><p>O que aconteceu com seu dinheiro</p></div>
            <button type="button" className="text-button" onClick={() => onNavigate('Transações')}>Ver todas <span>↗</span></button>
          </div>
          <TransactionList items={recent} />
        </section>
        <section className="insight-feature">
          <div className="insight-top"><span className="sparkle-mark"><Sparkles size={17} /></span><span>LEITURA DA IA</span><span className="ai-pill">IA</span></div>
          <h2>{insightsData?.insights[0]?.title ?? insightsData?.headline ?? 'Analisando seu mês.'}</h2>
          <p>{insightsData?.insights[0]?.description ?? insightsData?.summary ?? 'Seus dados estão sendo analisados continuamente.'}</p>
          <div className="insight-footer"><span><span className="insight-live" /> Feito com seus dados</span><button type="button" onClick={() => onNavigate('Insights de IA')}>Explorar insight <span>↗</span></button></div>
        </section>
      </div>
      <section className="health-strip">
        <div className="health-icon"><Gauge size={20} /></div>
        <div className="health-copy"><strong>Sua saúde financeira está {((insightsData?.healthScore ?? 0) >= 70) ? 'estável' : 'em atenção'}</strong><span>Reserva, equilíbrio mensal e constância de economia compõem essa leitura.</span></div>
        <div className="health-score"><strong>{insightsData?.healthScore ?? 0}</strong><span>/ 100</span></div>
        <div className="health-meter"><div><i style={{ width: `${insightsData?.healthScore ?? 0}%` }} /></div><span>Atualizado em tempo real</span></div>
        <button type="button" className="text-button" onClick={() => onNavigate('Insights de IA')}>Entender o cálculo <span>↗</span></button>
      </section>
    </>
  )
}

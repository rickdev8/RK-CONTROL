'use client'

import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownLeft, ArrowUpRight, Download, Wallet } from 'lucide-react'
import type { MonthlyFlow } from '@/lib/types'
import { brl, PageHeading } from '@/components/fincontrol/shared/shared'
import './reports-view.css'

export function ReportsView({ monthlyFlow, onExport }: { monthlyFlow: MonthlyFlow[]; onExport: () => void }) {
  const safeFlow = monthlyFlow.length > 0 ? monthlyFlow : [{ month: 'Atual', entradas: 0, saidas: 0 }]
  const [selectedIndex, setSelectedIndex] = useState(safeFlow.length - 1)
  const index = Math.min(selectedIndex, safeFlow.length - 1)
  const current = safeFlow[index]
  const net = current.entradas - current.saidas
  const savedRate = current.entradas > 0 ? Math.max(Math.round((net / current.entradas) * 100), 0) : 0

  return (
    <>
      <PageHeading
        title="Relatórios"
        description="Entradas, saídas e saldo por período."
        action={<button type="button" className="secondary-button" onClick={onExport}><Download size={16} /> Exportar CSV</button>}
      />
      <section className="report-summary">
        <div className="report-summary-head">
          <div><span className="eyebrow">RESUMO DO PERÍODO</span><h2>{current.month}</h2></div>
          <div className="report-date-filters">
            <label htmlFor="report-month">Mês</label>
            <select id="report-month" value={index} onChange={(event) => setSelectedIndex(Number(event.target.value))}>
              {safeFlow.map((item, idx) => <option key={`${item.month}-${idx}`} value={idx}>{item.month}</option>)}
            </select>
          </div>
        </div>
        <div className="report-summary-layout">
          <div className="report-balance-card">
            <div className="report-balance-label"><span><Wallet size={14} /></span>Resultado do mês</div>
            <strong>{brl(net)}</strong>
            <p>{savedRate}% da renda guardada</p>
            <div className="report-balance-meter"><span style={{ width: `${Math.min(savedRate, 100)}%` }} /></div>
          </div>
          <div className="report-flow-summary">
            <div className="report-flow-item"><span className="report-flow-icon income"><ArrowDownLeft size={15} /></span><div><span>Entradas</span><small>Total recebido</small></div><strong>{brl(current.entradas)}</strong></div>
            <div className="report-flow-item"><span className="report-flow-icon expense"><ArrowUpRight size={15} /></span><div><span>Saídas</span><small>Total gasto</small></div><strong>{brl(current.saidas)}</strong></div>
          </div>
        </div>
      </section>
      <section className="panel report-panel">
        <div className="panel-heading"><div><h2>Comparativo mensal</h2><p>Entradas e saídas nos últimos {safeFlow.length} meses</p></div><span className="report-period-count">{safeFlow.length} meses</span></div>
        <div className="report-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={safeFlow} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="2 5" vertical={false} stroke="var(--line)" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-text)', fontSize: 11 }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--muted-text)', fontSize: 10 }} tickFormatter={(value: number) => `R$${value / 1000}k`} />
              <Tooltip formatter={(value) => brl(Number(value))} contentStyle={{ borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface)', fontSize: 12 }} />
              <Bar dataKey="entradas" fill="#167A68" radius={[4, 4, 0, 0]} />
              <Bar dataKey="saidas" fill="#D59A45" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </>
  )
}

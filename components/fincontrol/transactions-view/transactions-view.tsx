'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Filter, Plus, Search, X } from 'lucide-react'
import type { PageMeta } from '@/lib/services/finance'
import type { Account, Category, Transaction } from '@/lib/types'
import { CurrencyInput } from '@/components/fincontrol/currency-input/currency-input'
import { PageHeading, Skeleton, Spinner, TransactionList } from '@/components/fincontrol/shared/shared'
import type { TransactionSort } from '@/components/fincontrol/shared/shared'
import './transactions-view.css'

type Props = {
  items: Transaction[]
  meta: PageMeta
  loading?: boolean
  onPageChange: (page: number) => void
  query: string
  setQuery: (value: string) => void
  filter: string
  setFilter: (value: string) => void
  categories: Category[]
  accounts: Account[]
  categoryFilter: string
  setCategoryFilter: (value: string) => void
  accountFilter: string
  setAccountFilter: (value: string) => void
  dateFrom: string
  setDateFrom: (value: string) => void
  dateTo: string
  setDateTo: (value: string) => void
  minimumAmount: string
  setMinimumAmount: (value: string) => void
  maximumAmount: string
  setMaximumAmount: (value: string) => void
  sortOrder: TransactionSort
  setSortOrder: (value: TransactionSort) => void
  onAdd: () => void
  onExport: () => void
}

export function Transactions(props: Props) {
  const {
    items,
    meta,
    loading = false,
    onPageChange,
    query,
    setQuery,
    filter,
    setFilter,
    categories,
    accounts,
    categoryFilter,
    setCategoryFilter,
    accountFilter,
    setAccountFilter,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    minimumAmount,
    setMinimumAmount,
    maximumAmount,
    setMaximumAmount,
    sortOrder,
    setSortOrder,
    onAdd,
    onExport,
  } = props
  const [filtersOpen, setFiltersOpen] = useState(false)
  const activeFilterCount = [
    categoryFilter !== 'Todas',
    accountFilter !== 'Todas',
    Boolean(dateFrom),
    Boolean(dateTo),
    Boolean(minimumAmount),
    Boolean(maximumAmount),
  ].filter(Boolean).length

  function clearFilters() {
    setCategoryFilter('Todas')
    setAccountFilter('Todas')
    setDateFrom('')
    setDateTo('')
    setMinimumAmount('')
    setMaximumAmount('')
    setFilter('Todas')
  }
  const periodLabel = dateFrom || dateTo ? 'Período selecionado' : 'Movimentações'

  return (
    <>
      <PageHeading
        title="Transações"
        description="Cada movimento, no seu lugar."
        action={<button type="button" className="primary-button desktop-add" onClick={onAdd}><Plus size={17} /> Nova transação</button>}
      />
      <div className="toolbar">
        <label className="search-field">
          <Search size={17} />
          <input aria-label="Buscar transações" placeholder="Buscar transações" value={query} onChange={(event) => setQuery(event.target.value)} />
          {query && <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca"><X size={15} /></button>}
        </label>
        <div className="filter-tabs" aria-label="Filtrar por tipo">
          {[{ value: 'Todas', label: 'Todas' }, { value: 'Entradas', label: 'Só entradas' }, { value: 'Saídas', label: 'Só saídas' }].map(({ value, label }) => (
            <button key={value} type="button" className={filter === value ? 'selected' : ''} onClick={() => setFilter(value)}>{label}</button>
          ))}
        </div>
        <button type="button" className="secondary-button filter-button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
          <Filter size={16} /> Filtrar por{activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}
        </button>
        <button type="button" className="secondary-button export-button" onClick={onExport}><Download size={16} /> Exportar CSV</button>
      </div>
      {filtersOpen && (
        <div className="advanced-filters">
          <div className="advanced-filter-fields">
            <label>
              Categoria
              <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="Todas">Todas as categorias</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label>
              Conta
              <select value={accountFilter} onChange={(event) => setAccountFilter(event.target.value)}>
                <option value="Todas">Todas as contas</option>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
              </select>
            </label>
            <label>De<input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
            <label>Até<input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
            <label>Valor mínimo<CurrencyInput id="minimumAmount" name="minimumAmount" value={minimumAmount} onValueChange={setMinimumAmount} placeholder="0,00" /></label>
            <label>Valor máximo<CurrencyInput id="maximumAmount" name="maximumAmount" value={maximumAmount} onValueChange={setMaximumAmount} placeholder="Sem limite" /></label>
          </div>
          <div className="advanced-filter-actions">
            <span>{activeFilterCount ? `${activeFilterCount} filtros ativos` : 'Os filtros são aplicados na hora.'}</span>
            <button type="button" className="text-button" onClick={clearFilters}>Limpar filtros</button>
          </div>
        </div>
      )}
      <section className="panel full-transactions">
        <div className="table-top">
          <div>
            <strong>{periodLabel}</strong>
            <span>
              {loading ? (
                <span className="rk-inline-loading"><Spinner size={13} /> Buscando…</span>
              ) : (
                `${meta.total} movimentações encontradas`
              )}
            </span>
          </div>
          <label className="sort-control">
            <span>Ordenar</span>
            <select aria-label="Ordenar transações" value={sortOrder} onChange={(event) => setSortOrder(event.target.value as TransactionSort)}>
              <option value="normal">Normal</option>
              <option value="recent">Mais recente</option>
              <option value="oldest">Mais antiga</option>
              <option value="highest-income">Maior entrada</option>
              <option value="lowest-income">Menor entrada</option>
              <option value="highest-expense">Maior saída</option>
              <option value="lowest-expense">Menor saída</option>
            </select>
          </label>
        </div>
        {loading ? (
          <div className="transaction-list" aria-busy="true" aria-label="Carregando transações">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div className="transaction-row" key={idx}>
                <Skeleton width={31} height={31} radius={9} />
                <div className="transaction-copy" style={{ gap: 6 }}>
                  <Skeleton width="45%" height={12} />
                  <Skeleton width="30%" height={9} />
                </div>
                <div className="transaction-amount" style={{ gap: 6 }}>
                  <Skeleton width={72} height={12} />
                  <Skeleton width={54} height={9} />
                </div>
              </div>
            ))}
          </div>
        ) : items.length ? (
          <TransactionList items={items} />
        ) : (
          <div className="empty-state">
            <Search size={24} />
            <strong>Nenhuma transação encontrada</strong>
            <span>Tente outro termo ou remova os filtros.</span>
          </div>
        )}
        <div className="pagination-bar">
          <span className="pagination-info">
            Página {meta.page} de {meta.totalPages} · exibindo até 10 por página
          </span>
          <div className="pagination-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={loading || meta.page <= 1}
              onClick={() => onPageChange(meta.page - 1)}
            >
              <ChevronLeft size={15} /> Anterior
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={loading || meta.page >= meta.totalPages}
              onClick={() => onPageChange(meta.page + 1)}
            >
              Próxima <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </section>
    </>
  )
}

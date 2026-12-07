'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import { ApiClientError } from '@/lib/api/client'
import { fetchCategoriesPage, type PageMeta } from '@/lib/services/finance'
import type { Category } from '@/lib/types'
import { brl, PageHeading, Skeleton, Spinner } from '@/components/fincontrol/shared/shared'
import './categories-view.css'

export function CategoriesView({
  onAddCategory,
}: {
  onAddCategory: (payload: { name: string; color: string; budgetLimit?: number }) => Promise<void>
}) {
  const [items, setItems] = useState<Category[]>([])
  const [meta, setMeta] = useState<PageMeta>({ page: 1, pageSize: 10, total: 0, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadPage = useCallback(async (page: number) => {
    setLoading(true)
    try {
      const res = await fetchCategoriesPage(page, 10)
      setItems(res.items)
      setMeta(res.meta)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadPage(1)
  }, [loadPage])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const budget = Number(form.get('budget') || 0)
    const color = String(form.get('color') ?? '#167A68')

    if (!name) {
      setError('Dê um nome para a categoria.')
      return
    }

    setSubmitting(true)
    try {
      await onAddCategory({ name, color, budgetLimit: budget > 0 ? budget : undefined })
      setError('')
      setOpen(false)
      await loadPage(1)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Não foi possível criar a categoria.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageHeading
        title="Categorias"
        description="Organize suas movimentações do seu jeito."
        action={<button type="button" className="primary-button desktop-add" onClick={() => setOpen(true)}><Plus size={17} /> Nova categoria</button>}
      />
      <section className="panel categories-only-panel">
        {loading ? (
          <div aria-busy="true" aria-label="Carregando categorias">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div className="category-manage-row" key={idx}>
                <Skeleton width={29} height={29} radius={8} />
                <div style={{ flex: 1 }}><Skeleton width="42%" height={12} /></div>
                <Skeleton width={9} height={9} radius={9} />
                <Skeleton width={68} height={11} />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="category-manage-row"><span>Nenhuma categoria cadastrada.</span></div>
        ) : (
          items.map((category) => (
            <div className="category-manage-row" key={category.id}>
              <span className="category-icon" style={{ color: category.color, backgroundColor: `${category.color}18` }}>{category.icon}</span>
              <strong>{category.name}</strong>
              <span className="category-dot" style={{ backgroundColor: category.color }} />
              <span>{category.budget > 0 ? brl(category.budget) : 'Sem limite'}</span>
            </div>
          ))
        )}
        <div className="categories-pagination">
          <span className="categories-pagination-info">
            {loading ? (
              <span className="rk-inline-loading"><Spinner size={12} /> Carregando categorias…</span>
            ) : (
              `Página ${meta.page} de ${meta.totalPages} · ${meta.total} categorias (10 por página)`
            )}
          </span>
          <div className="categories-pagination-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={loading || meta.page <= 1}
              onClick={() => void loadPage(meta.page - 1)}
            >
              <ChevronLeft size={15} /> Anterior
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={loading || meta.page >= meta.totalPages}
              onClick={() => void loadPage(meta.page + 1)}
            >
              Próxima <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </section>
      {open && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Nova categoria">
          <form className="transaction-modal category-form-modal transaction-form" onSubmit={submit}>
            <div className="modal-head">
              <div><span className="eyebrow">NOVA CATEGORIA</span><h2>Criar categoria</h2></div>
              <button type="button" className="icon-button" aria-label="Fechar" onClick={() => setOpen(false)}><X size={18} /></button>
            </div>
            <label>Nome<input name="name" placeholder="Ex.: Educação" /></label>
            <label>Cor<input className="category-color-input" name="color" type="color" defaultValue="#167A68" /></label>
            <label>Limite mensal (opcional)<input name="budget" type="number" min="0" step="0.01" placeholder="0,00" /></label>
            {error && <p className="smart-form-error" role="alert">{error}</p>}
            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting ? <><Spinner size={15} /> Criando…</> : 'Criar categoria'}
            </button>
          </form>
        </div>
      )}
    </>
  )
}

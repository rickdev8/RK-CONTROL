'use client'

import { useState } from 'react'
import { AlertTriangle, MoreHorizontal, Plus, Target } from 'lucide-react'
import type { Budget, Category, Goal } from '@/lib/types'
import { brl, PageHeading, Spinner } from '@/components/fincontrol/shared/shared'
import './budgets-view.css'

type Props = {
  categories: Category[]
  budgetItems: Budget[]
  goalItems: Goal[]
  onUpsertBudget: (categoryId: string, limitAmount: number) => Promise<void>
  onUpdateBudget: (budgetId: string, limitAmount: number) => Promise<void>
  onDeleteBudget: (budgetId: string) => Promise<void>
  onContributeGoal: (goalId: string, amount: number) => Promise<void>
}

export function BudgetsView({
  categories,
  budgetItems,
  goalItems,
  onUpsertBudget,
  onUpdateBudget,
  onDeleteBudget,
  onContributeGoal,
}: Props) {
  const [openBudgetMenu, setOpenBudgetMenu] = useState<string | null>(null)
  const [editingBudget, setEditingBudget] = useState<string | null>(null)
  const [creatingBudget, setCreatingBudget] = useState(false)
  const [budgetMessage, setBudgetMessage] = useState('')
  const [activeGoal, setActiveGoal] = useState<string | null>(null)
  const [goalAmount, setGoalAmount] = useState('')
  const [goalMessage, setGoalMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const remainingTotal = budgetItems.reduce((sum, item) => sum + Math.max(item.limit - item.spent, 0), 0)

  async function saveBudgetLimit(event: React.FormEvent<HTMLFormElement>, budget: Budget) {
    event.preventDefault()
    const limit = Number(new FormData(event.currentTarget).get('limit'))
    if (!limit || limit <= 0 || !budget.id) {
      setBudgetMessage('Informe um limite maior que zero.')
      return
    }
    setBusy(true)
    try {
      await onUpdateBudget(budget.id, limit)
      setEditingBudget(null)
      setBudgetMessage('Limite atualizado.')
    } catch {
      setBudgetMessage('Não foi possível atualizar o limite.')
    } finally {
      setBusy(false)
    }
  }

  async function createBudget(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const categoryId = String(form.get('categoryId'))
    const limit = Number(form.get('limit'))
    if (!categoryId || !limit || limit <= 0) {
      setBudgetMessage('Escolha uma categoria e informe um limite maior que zero.')
      return
    }
    setBusy(true)
    try {
      await onUpsertBudget(categoryId, limit)
      setCreatingBudget(false)
      setBudgetMessage('Orçamento salvo.')
    } catch {
      setBudgetMessage('Não foi possível salvar o orçamento.')
    } finally {
      setBusy(false)
    }
  }

  async function removeBudget(budget: Budget) {
    if (!budget.id) return
    setBusy(true)
    try {
      await onDeleteBudget(budget.id)
      setOpenBudgetMenu(null)
      setBudgetMessage('Orçamento removido.')
    } catch {
      setBudgetMessage('Não foi possível remover o orçamento.')
    } finally {
      setBusy(false)
    }
  }

  async function addToGoal(event: React.FormEvent<HTMLFormElement>, goalId: string) {
    event.preventDefault()
    const amount = Number(goalAmount.replace(/\./g, '').replace(',', '.'))
    if (!amount || amount <= 0) {
      setGoalMessage('Informe um valor maior que zero.')
      return
    }
    setBusy(true)
    try {
      await onContributeGoal(goalId, amount)
      setActiveGoal(null)
      setGoalAmount('')
      setGoalMessage('Valor adicionado à meta.')
    } catch {
      setGoalMessage('Não foi possível adicionar o valor à meta.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeading
        title="Orçamentos e metas"
        description={`Você ainda tem ${brl(remainingTotal)} disponíveis nos limites deste mês.`}
        action={
          <button type="button" className="primary-button desktop-add" onClick={() => setCreatingBudget(!creatingBudget)}>
            <Plus size={17} /> Novo orçamento
          </button>
        }
      />
      {budgetMessage && <p className="budget-feedback" role="status">{budgetMessage}</p>}
      {creatingBudget && (
        <form className="budget-edit-form" onSubmit={createBudget}>
          <label>
            Categoria
            <select name="categoryId" defaultValue="">
              <option value="" disabled>Escolha uma categoria</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
          <label>
            Limite mensal (R$)
            <input name="limit" type="number" min="1" step="0.01" placeholder="0,00" />
          </label>
          <div>
            <button type="button" className="secondary-button" onClick={() => setCreatingBudget(false)}>Cancelar</button>
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? <><Spinner size={14} /> Salvando…</> : 'Salvar'}
            </button>
          </div>
        </form>
      )}
      <div className="budget-grid">
        {budgetItems.map((budget) => {
          const percent = budget.limit > 0 ? Math.min((budget.spent / budget.limit) * 100, 100) : 0
          const nearLimit = budget.limit > 0 && budget.spent / budget.limit >= 0.8
          return (
            <article className="budget-card" key={budget.category}>
              <div className="budget-card-head">
                <span className="category-icon" style={{ color: budget.color, backgroundColor: `${budget.color}18` }}>{budget.icon}</span>
                <div><strong>{budget.category}</strong><span>Limite mensal</span></div>
                <div className="budget-menu-wrap">
                  <button
                    type="button"
                    className="icon-button subtle"
                    aria-label={`Opções de ${budget.category}`}
                    onClick={() => setOpenBudgetMenu(openBudgetMenu === budget.category ? null : budget.category)}
                  >
                    <MoreHorizontal size={16} />
                  </button>
                  {openBudgetMenu === budget.category && (
                    <div className="budget-menu">
                      <button type="button" onClick={() => { setEditingBudget(budget.category); setOpenBudgetMenu(null) }}>Editar limite</button>
                      <button type="button" onClick={() => removeBudget(budget)}>Remover</button>
                    </div>
                  )}
                </div>
              </div>
              <div className="budget-amount"><strong>{brl(budget.spent)}</strong><span>de {brl(budget.limit)}</span></div>
              <div className="progress-track"><i style={{ width: `${percent}%`, backgroundColor: nearLimit ? '#D59A45' : budget.color }} /></div>
              <div className="budget-caption"><span>{Math.round(percent)}% usado</span><span>Restam {brl(Math.max(budget.limit - budget.spent, 0))}</span></div>
              {nearLimit && <div className="budget-alert"><AlertTriangle size={12} /> {budget.spent >= budget.limit ? 'Limite atingido' : 'Perto do limite'}</div>}
              {editingBudget === budget.category && (
                <form className="budget-edit-form" onSubmit={(event) => saveBudgetLimit(event, budget)}>
                  <label>Novo limite (R$)<input name="limit" type="number" min="1" step="0.01" defaultValue={budget.limit} /></label>
                  <div>
                    <button type="button" className="secondary-button" onClick={() => setEditingBudget(null)}>Cancelar</button>
                    <button type="submit" className="primary-button" disabled={busy}>
              {busy ? <><Spinner size={14} /> Salvando…</> : 'Salvar'}
            </button>
                  </div>
                </form>
              )}
            </article>
          )
        })}
      </div>
      <div className="goals-kicker"><span className="eyebrow">SUAS METAS</span></div>
      {goalMessage && <p className="goal-feedback" role="status">{goalMessage}</p>}
      <div className="goal-grid">
        {goalItems.map((goal) => {
          const percent = goal.target > 0 ? Math.min((goal.saved / goal.target) * 100, 100) : 0
          return (
            <article className={`goal-card ${activeGoal === goal.id ? 'goal-card-editing' : ''}`} key={goal.id}>
              <div className="goal-overview">
                <span className="goal-icon"><Target size={18} /></span>
                <div className="goal-content">
                  <h3>{goal.name}</h3>
                  {goal.dueDate && (
                    <p>Até {new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(`${goal.dueDate}T12:00:00`))}</p>
                  )}
                  <div className="goal-values"><strong>{brl(goal.saved)}</strong><span>de {brl(goal.target)}</span></div>
                  <div className="progress-track goal-track"><i style={{ width: `${percent}%` }} /></div>
                  <span className="goal-percent">{Math.round(percent)}% concluído</span>
                </div>
                <button
                  type="button"
                  className="secondary-button goal-action"
                  onClick={() => { setActiveGoal(activeGoal === goal.id ? null : goal.id); setGoalAmount(''); setGoalMessage('') }}
                >
                  Adicionar valor
                </button>
              </div>
              {activeGoal === goal.id && (
                <form className="goal-add-form" onSubmit={(event) => addToGoal(event, goal.id)}>
                  <div className="goal-form-heading"><strong>Quanto você quer guardar?</strong><span>O valor entra no total já guardado desta meta.</span></div>
                  <label className="goal-add-field">
                    <span>Valor</span>
                    <span className="goal-amount-control">
                      <span>R$</span>
                      <input inputMode="decimal" value={goalAmount} onChange={(event) => setGoalAmount(event.target.value)} placeholder="0,00" autoFocus />
                    </span>
                  </label>
                  <div className="goal-form-actions">
                    <button type="button" className="secondary-button" onClick={() => setActiveGoal(null)}>Cancelar</button>
                    <button type="submit" className="primary-button" disabled={busy}>Adicionar</button>
                  </div>
                </form>
              )}
            </article>
          )
        })}
      </div>
    </>
  )
}

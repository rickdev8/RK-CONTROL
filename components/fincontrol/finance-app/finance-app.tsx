'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import './finance-app.css'
import {
  Activity,
  ArrowLeftRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Tag,
  Target,
  Wallet,
  X,
} from 'lucide-react'
import type { ApiUser } from '@/lib/api/client'
import type { Account, AppNotification, Budget, Category, Goal, MonthlyFlow, Transaction } from '@/lib/types'
import { logout, restoreSession, updatePreferences } from '@/lib/services/auth'
import {
  askInsightsQuestionApi,
  contributeToGoalApi,
  createCategoryApi,
  createTransactionApi,
  deleteBudgetApi,
  downloadTransactionsCsv,
  fetchInsightsApi,
  fetchTransactionsPage,
  loadWorkspaceData,
  markAllNotificationsReadApi,
  sendInsightFeedbackApi,
  type InsightsPayload,
  type PageMeta,
  updateBudgetApi,
  upsertBudgetApi,
} from '@/lib/services/finance'
import { SmartEntryPanel, type SaveTransactionInput } from '@/components/fincontrol/smart-entry-panel/smart-entry-panel'
import { parseCurrencyValue } from '@/components/fincontrol/currency-input/currency-input'
import { Spinner, type Section, type TransactionSort } from '@/components/fincontrol/shared/shared'
import { Dashboard } from '@/components/fincontrol/dashboard/dashboard'
import { Transactions } from '@/components/fincontrol/transactions-view/transactions-view'
import { InsightsView } from '@/components/fincontrol/insights-view/insights-view'
import { BudgetsView } from '@/components/fincontrol/budgets-view/budgets-view'
import { ReportsView } from '@/components/fincontrol/reports-view/reports-view'
import { NotificationsView } from '@/components/fincontrol/notifications-view/notifications-view'
import { CategoriesView } from '@/components/fincontrol/categories-view/categories-view'
import { SettingsView } from '@/components/fincontrol/settings-view/settings-view'

const navItems: { label: Section; icon: typeof LayoutDashboard }[] = [
  { label: 'Visão geral', icon: LayoutDashboard },
  { label: 'Transações', icon: ArrowLeftRight },
  { label: 'Insights de IA', icon: Sparkles },
  { label: 'Orçamentos e metas', icon: Target },
  { label: 'Relatórios', icon: Activity },
  { label: 'Categorias', icon: Tag },
]

const mobileTabs: { label: string; section: Section; icon: typeof LayoutDashboard }[] = [
  { label: 'Início', section: 'Visão geral', icon: LayoutDashboard },
  { label: 'Lista', section: 'Transações', icon: ArrowLeftRight },
  { label: 'Insights', section: 'Insights de IA', icon: Sparkles },
  { label: 'Metas', section: 'Orçamentos e metas', icon: Target },
  { label: 'Avisos', section: 'Notificações', icon: Bell },
]

function initialsFor(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'RK'
}

function AvatarBadge({ user, className = 'avatar' }: { user: ApiUser; className?: string }) {
  if (user.avatarUrl) {
    return (
      <div className={className} style={{ overflow: 'hidden', padding: 0 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={user.avatarUrl} alt={user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
    )
  }
  return <div className={className}>{initialsFor(user.name)}</div>
}

export function FinanceApp() {
  const router = useRouter()
  const [user, setUser] = useState<ApiUser | null>(null)
  const [booting, setBooting] = useState(true)
  const [section, setSection] = useState<Section>('Visão geral')

  const [recentItems, setRecentItems] = useState<Transaction[]>([])
  const [txPageItems, setTxPageItems] = useState<Transaction[]>([])
  const [txMeta, setTxMeta] = useState<PageMeta>({ page: 1, pageSize: 10, total: 0, totalPages: 1 })
  const [txPage, setTxPage] = useState(1)
  const [txLoading, setTxLoading] = useState(false)

  const [accountItems, setAccountItems] = useState<Account[]>([])
  const [categoryItems, setCategoryItems] = useState<Category[]>([])
  const [incomeCategoryItems, setIncomeCategoryItems] = useState<Category[]>([])
  const [budgetItems, setBudgetItems] = useState<Budget[]>([])
  const [goalItems, setGoalItems] = useState<Goal[]>([])
  const [monthlyFlow, setMonthlyFlow] = useState<MonthlyFlow[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadNotifications, setUnreadNotifications] = useState(0)
  const [dashboardSummary, setDashboardSummary] = useState({ balance: 0, monthIncome: 0, monthExpense: 0, savingsRate: 0 })
  const [insightsData, setInsightsData] = useState<InsightsPayload | null>(null)
  const [loadingInsights, setLoadingInsights] = useState(false)
  const [askingAi, setAskingAi] = useState(false)

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [dark, setDark] = useState(false)
  const [notice, setNotice] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [filter, setFilter] = useState('Todas')
  const [categoryFilter, setCategoryFilter] = useState('Todas')
  const [accountFilter, setAccountFilter] = useState('Todas')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [minimumAmount, setMinimumAmount] = useState('')
  const [maximumAmount, setMaximumAmount] = useState('')
  const [sortOrder, setSortOrder] = useState<TransactionSort>('normal')
  const [mobileNav, setMobileNav] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 280)
    return () => window.clearTimeout(timer)
  }, [query])

  const loadTransactions = useCallback(
    async (targetPage: number) => {
      setTxLoading(true)
      try {
        const minVal = parseCurrencyValue(minimumAmount)
        const maxVal = parseCurrencyValue(maximumAmount)
        const res = await fetchTransactionsPage({
          page: targetPage,
          pageSize: 10,
          ...(debouncedQuery ? { search: debouncedQuery } : {}),
          ...(filter === 'Entradas' ? { kind: 'INCOME' } : filter === 'Saídas' ? { kind: 'EXPENSE' } : {}),
          ...(categoryFilter !== 'Todas' ? { categoryId: categoryFilter } : {}),
          ...(accountFilter !== 'Todas' ? { accountId: accountFilter } : {}),
          ...(dateFrom ? { dateFrom } : {}),
          ...(dateTo ? { dateTo } : {}),
          ...(minVal !== null ? { minAmount: String(minVal) } : {}),
          ...(maxVal !== null ? { maxAmount: String(maxVal) } : {}),
          ...(sortOrder !== 'normal' ? { sort: sortOrder } : {}),
        })
        setTxPageItems(res.items)
        setTxMeta(res.meta)
        setTxPage(res.meta.page)
      } finally {
        setTxLoading(false)
      }
    },
    [accountFilter, categoryFilter, dateFrom, dateTo, debouncedQuery, filter, maximumAmount, minimumAmount, sortOrder],
  )

  const refreshWorkspace = useCallback(async () => {
    const [data, insights] = await Promise.all([loadWorkspaceData(), fetchInsightsApi(false).catch(() => null)])
    setAccountItems(data.accounts)
    setCategoryItems(data.expenseCategories)
    setIncomeCategoryItems(data.incomeCategories)
    setRecentItems(data.transactions)
    setTxPageItems(data.transactions)
    setTxMeta(data.transactionsMeta)
    setBudgetItems(data.budgets)
    setGoalItems(data.goals)
    setMonthlyFlow(data.monthlyFlow)
    setNotifications(data.notifications)
    setUnreadNotifications(data.unreadNotifications)
    setDashboardSummary(data.dashboard)
    if (insights) setInsightsData(insights)
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      const restored = await restoreSession()
      if (!active) return
      if (!restored) {
        router.replace('/entrar')
        return
      }
      setUser(restored)
      setDark(restored.theme === 'DARK')
      try {
        await refreshWorkspace()
      } finally {
        if (active) setBooting(false)
      }
    })()
    return () => {
      active = false
    }
  }, [refreshWorkspace, router])

  // Sempre que filtros/busca/ordenação mudam na aba de Transações, busca página 1 (10 itens) no servidor.
  useEffect(() => {
    if (booting || !user || section !== 'Transações') return
    void loadTransactions(1)
  }, [booting, loadTransactions, section, user])

  function showNotice(message: string) {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3200)
  }

  async function saveTransactionFromPanel(payload: SaveTransactionInput) {
    await createTransactionApi(payload)
    await refreshWorkspace()
    if (section === 'Transações') await loadTransactions(1)
    showNotice('Transação salva')
  }

  async function askAssistant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question.trim() || askingAi) return
    setAskingAi(true)
    try {
      const res = await askInsightsQuestionApi(question.trim())
      setAnswer(res.answer)
    } catch {
      setAnswer('Não foi possível consultar a IA agora. Tente novamente em instantes.')
    } finally {
      setAskingAi(false)
    }
  }

  async function handleRefreshInsights() {
    setLoadingInsights(true)
    try {
      const refreshed = await fetchInsightsApi(true)
      setInsightsData(refreshed)
    } finally {
      setLoadingInsights(false)
    }
  }

  async function handleInsightFeedback(id: string, feedback: 'helpful' | 'not_helpful') {
    await sendInsightFeedbackApi(id, feedback)
    setInsightsData((current) =>
      current
        ? {
            ...current,
            insights: current.insights.map((item) => (item.id === id ? { ...item, feedback } : item)),
          }
        : null,
    )
  }

  async function handleExportCsv(onlyFiltered = false) {
    try {
      const params: Record<string, string> = {}
      if (onlyFiltered) {
        if (debouncedQuery) params.search = debouncedQuery
        if (filter === 'Entradas') params.kind = 'INCOME'
        if (filter === 'Saídas') params.kind = 'EXPENSE'
        if (categoryFilter !== 'Todas') params.categoryId = categoryFilter
        if (accountFilter !== 'Todas') params.accountId = accountFilter
        if (dateFrom) params.dateFrom = dateFrom
        if (dateTo) params.dateTo = dateTo
      }
      await downloadTransactionsCsv(params)
    } catch {
      showNotice('Não foi possível exportar o CSV.')
    }
  }

  async function handleToggleTheme() {
    const nextDark = !dark
    setDark(nextDark)
    try {
      const updated = await updatePreferences({ theme: nextDark ? 'DARK' : 'LIGHT' })
      setUser(updated)
    } catch {
      // mantém estado visual mesmo se offline
    }
  }

  async function handleLogout() {
    await logout()
    router.replace('/entrar')
  }

  if (booting || !user) {
    return (
      <div className={dark ? 'app-shell dark-theme rk-boot-screen' : 'app-shell rk-boot-screen'}>
        <div className="rk-boot-card" role="status" aria-live="polite">
          <div className="brand">
            <span className="brand-mark"><Wallet size={18} strokeWidth={2.4} /></span>
            <span>RK<span> control</span></span>
          </div>
          <div className="rk-boot-status">
            <Spinner size={16} />
            <span>Preparando seu espaço financeiro…</span>
          </div>
        </div>
      </div>
    )
  }

  const notificationsAllRead = unreadNotifications === 0

  return (
    <div className={dark ? 'app-shell dark-theme' : 'app-shell'}>
      <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#inicio" onClick={() => setSection('Visão geral')} aria-label="RK control, início">
          <span className="brand-mark"><Wallet size={18} strokeWidth={2.4} /></span>
          <span>RK<span> control</span></span>
        </a>
        <div className="workspace-label">SEU ESPAÇO</div>
        <nav className="side-nav" aria-label="Navegação principal">
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} type="button" className={`nav-link ${section === label ? 'active' : ''}`} onClick={() => { setSection(label); setMobileNav(false) }}>
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {label === 'Insights de IA' && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="ai-mini">
            <span className="ai-mini-icon"><Sparkles size={16} /></span>
            <div><strong>Seu mês está no caminho</strong><p>Você guardou {dashboardSummary.savingsRate}% da renda.</p></div>
          </div>
          <div className="profile">
            <button
              type="button"
              className={`icon-button profile-settings ${section === 'Configurações' ? 'active' : ''}`}
              aria-label="Configurações"
              title="Configurações"
              onClick={() => setSection('Configurações')}
            >
              <Settings size={18} />
            </button>
            <AvatarBadge user={user} className="avatar" />
            <div className="profile-copy"><strong>{user.name}</strong><span>Plano pessoal</span></div>
          </div>
        </div>
      </aside>
      {mobileNav && <button type="button" className="nav-backdrop" onClick={() => setMobileNav(false)} aria-label="Fechar menu" />}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="icon-button mobile-menu" aria-label="Abrir menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button>
            <div className="breadcrumb">RK control <span>/</span> {section}</div>
          </div>
          <div className="topbar-actions">
            <button type="button" className="period-button"><CalendarDays size={15} /> Mês atual <ChevronDown size={14} /></button>
            <button type="button" className="icon-button theme-button" onClick={handleToggleTheme} aria-label={dark ? 'Ativar tema claro' : 'Ativar tema escuro'}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button type="button" className="icon-button notification-button" aria-label={notificationsAllRead ? 'Abrir notificações' : 'Abrir notificações não lidas'} onClick={() => setSection('Notificações')}>
              <Bell size={18} />
              {!notificationsAllRead && <i />}
            </button>
            <AvatarBadge user={user} className="avatar top-avatar" />
          </div>
        </header>
        <div className="page-content">
          {section === 'Visão geral' && (
            <Dashboard
              userName={user.name}
              items={recentItems}
              monthlyFlow={monthlyFlow}
              totalIncome={dashboardSummary.monthIncome}
              totalExpense={dashboardSummary.monthExpense}
              balance={dashboardSummary.balance}
              savingsRate={dashboardSummary.savingsRate}
              budgetItems={budgetItems}
              insightsData={insightsData}
              onNavigate={setSection}
              onAdd={() => setShowForm(true)}
            />
          )}
          {section === 'Transações' && (
            <Transactions
              items={txPageItems}
              meta={txMeta}
              loading={txLoading}
              onPageChange={(nextPage) => {
                if (nextPage >= 1 && nextPage <= txMeta.totalPages && nextPage !== txPage) {
                  void loadTransactions(nextPage)
                }
              }}
              query={query}
              setQuery={setQuery}
              filter={filter}
              setFilter={setFilter}
              categories={categoryItems}
              accounts={accountItems}
              categoryFilter={categoryFilter}
              setCategoryFilter={setCategoryFilter}
              accountFilter={accountFilter}
              setAccountFilter={setAccountFilter}
              dateFrom={dateFrom}
              setDateFrom={setDateFrom}
              dateTo={dateTo}
              setDateTo={setDateTo}
              minimumAmount={minimumAmount}
              setMinimumAmount={setMinimumAmount}
              maximumAmount={maximumAmount}
              setMaximumAmount={setMaximumAmount}
              sortOrder={sortOrder}
              setSortOrder={setSortOrder}
              onAdd={() => setShowForm(true)}
              onExport={() => handleExportCsv(true)}
            />
          )}
          {section === 'Insights de IA' && (
            <InsightsView
              data={insightsData}
              loadingInsights={loadingInsights}
              onRefreshInsights={handleRefreshInsights}
              onFeedback={handleInsightFeedback}
              question={question}
              setQuestion={setQuestion}
              answer={answer}
              asking={askingAi}
              onAsk={askAssistant}
            />
          )}
          {section === 'Orçamentos e metas' && (
            <BudgetsView
              categories={categoryItems}
              budgetItems={budgetItems}
              goalItems={goalItems}
              onUpsertBudget={async (categoryId, limitAmount) => {
                await upsertBudgetApi(categoryId, limitAmount)
                await refreshWorkspace()
              }}
              onUpdateBudget={async (budgetId, limitAmount) => {
                await updateBudgetApi(budgetId, limitAmount)
                await refreshWorkspace()
              }}
              onDeleteBudget={async (budgetId) => {
                await deleteBudgetApi(budgetId)
                await refreshWorkspace()
              }}
              onContributeGoal={async (goalId, amount) => {
                await contributeToGoalApi(goalId, amount)
                await refreshWorkspace()
              }}
            />
          )}
          {section === 'Relatórios' && <ReportsView monthlyFlow={monthlyFlow} onExport={() => handleExportCsv(false)} />}
          {section === 'Notificações' && (
            <NotificationsView
              notifications={notifications}
              allRead={notificationsAllRead}
              onMarkAllRead={async () => {
                await markAllNotificationsReadApi()
                await refreshWorkspace()
              }}
            />
          )}
          {section === 'Categorias' && (
            <CategoriesView
              onAddCategory={async (payload) => {
                await createCategoryApi(payload)
                await refreshWorkspace()
                showNotice('Categoria criada')
              }}
            />
          )}
          {section === 'Configurações' && (
            <SettingsView
              user={user}
              onUserUpdated={setUser}
              dark={dark}
              budgetAlerts={user.budgetAlerts}
              weeklySummary={user.weeklySummary}
              onToggleDark={handleToggleTheme}
              onToggleBudgetAlerts={async () => {
                const updated = await updatePreferences({ budgetAlerts: !user.budgetAlerts })
                setUser(updated)
              }}
              onToggleWeeklySummary={async () => {
                const updated = await updatePreferences({ weeklySummary: !user.weeklySummary })
                setUser(updated)
              }}
              onExportData={() => handleExportCsv(false)}
              onLogout={handleLogout}
              onSessionEnded={() => router.replace('/entrar')}
            />
          )}
        </div>
      </main>
      <button type="button" className="mobile-add" onClick={() => setShowForm(true)} aria-label="Nova transação"><Plus size={21} /><span>Nova transação</span></button>
      <nav className="mobile-tabs" aria-label="Navegação mobile">
        {mobileTabs.map(({ label, section: target, icon: Icon }) => (
          <button key={label} type="button" className={section === target ? 'selected' : ''} onClick={() => setSection(target)}>
            <Icon size={19} /><span>{label}</span>
          </button>
        ))}
      </nav>
      {showForm && (
        <SmartEntryPanel
          accounts={accountItems}
          categories={categoryItems}
          incomeCategories={incomeCategoryItems}
          onClose={() => setShowForm(false)}
          onSave={saveTransactionFromPanel}
        />
      )}
      {notice && <div className="toast" role="status"><Check size={16} />{notice}<button type="button" onClick={() => setNotice('')} aria-label="Fechar aviso"><X size={15} /></button></div>}
    </div>
  )
}

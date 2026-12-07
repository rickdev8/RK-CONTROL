'use client'

import { useState } from 'react'
import { AlertCircle, Camera, Check, ClipboardPaste, FileImage, LoaderCircle, Pencil, Sparkles, WandSparkles, X } from 'lucide-react'
import { CurrencyInput } from '@/components/fincontrol/currency-input/currency-input'
import { confidenceMessage, interpretReceipt, interpretSmartEntry } from '@/lib/services/smart-entry'
import type {
  Account,
  Category,
  ConfidenceLevel,
  SmartEntryField,
  SmartEntryMode,
  SmartEntryResponse,
  SmartEntrySuggestion,
  TransactionKind,
} from '@/lib/types'
import './smart-entry-panel.css'

const modeOptions: { id: SmartEntryMode; label: string; icon: typeof WandSparkles }[] = [
  { id: 'write', label: 'Escrever', icon: WandSparkles },
  { id: 'receipt', label: 'Foto do comprovante', icon: Camera },
  { id: 'bank-message', label: 'Colar mensagem do banco', icon: ClipboardPaste },
]

function todayInputValue() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

export type SaveTransactionInput = {
  accountId: string
  categoryId: string | null
  kind: TransactionKind
  amount: number
  description: string
  occurredOn: string
  origin: 'ai' | 'manual'
  sourceText?: string
  sourceImageName?: string
}

export function SmartEntryPanel({
  accounts,
  categories: categoryOptions,
  incomeCategories: incomeCategoryOptions,
  onClose,
  onSave,
}: {
  accounts: Account[]
  categories: Category[]
  incomeCategories: Category[]
  onClose: () => void
  onSave: (payload: SaveTransactionInput) => Promise<void>
}) {
  const [entryMethod, setEntryMethod] = useState<'smart' | 'manual'>('smart')
  const [mode, setMode] = useState<SmartEntryMode>('write')
  const [manualKind, setManualKind] = useState<TransactionKind>('expense')
  const [suggestedKind, setSuggestedKind] = useState<TransactionKind>('expense')
  const manualCategoryOptions = manualKind === 'income' ? incomeCategoryOptions : categoryOptions
  const suggestedCategoryOptions = suggestedKind === 'income' ? incomeCategoryOptions : categoryOptions
  const [input, setInput] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'needs-detail' | 'image-error' | 'suggested' | 'saved'>('idle')
  const [suggestion, setSuggestion] = useState<SmartEntrySuggestion | null>(null)
  const [message, setMessage] = useState('')
  const [originalImage, setOriginalImage] = useState<string>()
  const [showOriginal, setShowOriginal] = useState(false)
  const [correctionMessage, setCorrectionMessage] = useState(false)
  const [saving, setSaving] = useState(false)

  const defaultAccountId = accounts[0]?.id ?? ''

  function clearInterpretation() {
    setStatus('idle')
    setSuggestion(null)
    setSuggestedKind('expense')
    setMessage('')
    setOriginalImage(undefined)
    setShowOriginal(false)
    setCorrectionMessage(false)
  }

  async function interpretText() {
    setStatus('loading')
    setMessage('')
    try {
      const result = await interpretSmartEntry(input, mode === 'bank-message' ? 'bank-message' : 'write')
      applyInterpretation(result)
    } catch {
      setMessage('Não foi possível interpretar agora. Tente novamente.')
      setStatus('needs-detail')
    }
  }

  function applyInterpretation(result: SmartEntryResponse) {
    if (result.status === 'suggested') {
      setSuggestion(result)
      setSuggestedKind(result.draft.kind)
      setStatus('suggested')
      return
    }
    setSuggestion(null)
    setMessage(result.message)
    setStatus(result.status)
  }

  async function readImage(file?: File) {
    if (!file) return
    setStatus('loading')
    setMessage('')
    try {
      const result = await interpretReceipt({ name: file.name, type: file.type, size: file.size })
      if (result.status === 'suggested') {
        const reader = new FileReader()
        reader.onload = () => {
          setOriginalImage(String(reader.result))
          setSuggestion(result)
          setSuggestedKind(result.draft.kind)
          setStatus('suggested')
        }
        reader.onerror = () => {
          setMessage('Não consegui abrir a imagem. Tente selecionar outra foto nítida do comprovante.')
          setStatus('image-error')
        }
        reader.readAsDataURL(file)
        return
      }
      applyInterpretation(result)
    } catch {
      setMessage('Não consegui processar esta imagem agora.')
      setStatus('image-error')
    }
  }

  async function saveSuggestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!suggestion) return
    const form = new FormData(event.currentTarget)
    const amount = Number(form.get('amount'))
    const description = String(form.get('description')).trim()
    const occurredOn = String(form.get('date'))
    const accountId = String(form.get('accountId')) || defaultAccountId
    const categoryId = String(form.get('categoryId')) || null

    if (!description || !amount || amount <= 0 || !occurredOn || !accountId) {
      setMessage('Confira a descrição, o valor, a conta e a data antes de salvar.')
      return
    }
    setSaving(true)
    try {
      await onSave({
        accountId,
        categoryId,
        kind: String(form.get('kind')) as TransactionKind,
        amount,
        description,
        occurredOn,
        origin: 'ai',
        ...(mode === 'receipt' ? { sourceImageName: suggestion.imageName } : { sourceText: input.trim() }),
      })
      setStatus('saved')
    } catch {
      setMessage('Não foi possível salvar agora. Confira os campos e tente novamente.')
    } finally {
      setSaving(false)
    }
  }

  async function saveManual(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const amount = Number(form.get('amount'))
    const description = String(form.get('description')).trim()
    const occurredOn = String(form.get('date'))
    const accountId = String(form.get('accountId')) || defaultAccountId
    const categoryId = String(form.get('categoryId')) || null

    if (!description || !amount || amount <= 0 || !occurredOn || !accountId) {
      setMessage('Confira a descrição, o valor, a conta e a data antes de salvar.')
      return
    }
    setSaving(true)
    try {
      await onSave({
        accountId,
        categoryId,
        kind: String(form.get('kind')) as TransactionKind,
        amount,
        description,
        occurredOn,
        origin: 'manual',
      })
      setStatus('saved')
    } catch {
      setMessage('Não foi possível salvar agora. Confira os campos e tente novamente.')
    } finally {
      setSaving(false)
    }
  }

  function focusCorrection() {
    setCorrectionMessage(true)
    document.getElementById('smart-amount')?.focus()
  }

  return (
    <div className="modal-backdrop smart-entry-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="transaction-modal smart-entry-panel" role="dialog" aria-modal="true" aria-labelledby="smart-entry-title">
        <div className="modal-head smart-entry-head">
          <div><span className="eyebrow">NOVA MOVIMENTAÇÃO</span><h2 id="smart-entry-title">Nova transação</h2><p>Escolha entre uma sugestão inteligente ou preencher os campos manualmente.</p></div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar entrada inteligente"><X size={20} /></button>
        </div>

        {status !== 'saved' && (
          <div className="entry-method-switch" role="group" aria-label="Escolha como preencher a transação">
            <button type="button" aria-pressed={entryMethod === 'smart'} disabled={status === 'loading'} className={entryMethod === 'smart' ? 'active' : ''} onClick={() => { setEntryMethod('smart'); clearInterpretation() }}>
              <Sparkles size={17} /><span><strong>Entrada inteligente</strong><small>Sugestão da IA para revisar</small></span>
            </button>
            <button type="button" aria-pressed={entryMethod === 'manual'} disabled={status === 'loading'} className={entryMethod === 'manual' ? 'active' : ''} onClick={() => { setEntryMethod('manual'); clearInterpretation() }}>
              <Pencil size={17} /><span><strong>Preencher manualmente</strong><small>Digite nos campos</small></span>
            </button>
          </div>
        )}

        {entryMethod === 'smart' && status !== 'saved' && (
          <div className="smart-entry-tabs" role="tablist" aria-label="Como adicionar a transação">
            {modeOptions.map(({ id, label, icon: Icon }) => (
              <button key={id} id={`smart-tab-${id}`} type="button" role="tab" aria-controls={`smart-panel-${id}`} aria-selected={mode === id} disabled={status === 'loading'} className={mode === id ? 'active' : ''} onClick={() => { setMode(id); clearInterpretation() }}>
                <Icon size={15} /><span>{label}</span>
              </button>
            ))}
          </div>
        )}

        {entryMethod === 'smart' && mode === 'write' && status !== 'saved' && (
          <div className="smart-input-block" id="smart-panel-write" role="tabpanel" aria-labelledby="smart-tab-write">
            <label htmlFor="smart-entry-text">O que aconteceu?</label>
            <textarea id="smart-entry-text" value={input} onChange={(event) => { setInput(event.target.value); clearInterpretation() }} placeholder="Ex.: gastei 45 no mercado ontem no cartão" rows={3} />
            <button className="primary-button smart-interpret-button" type="button" onClick={interpretText} disabled={!input.trim() || status === 'loading'}><Sparkles size={16} /> Interpretar com IA</button>
          </div>
        )}

        {entryMethod === 'smart' && mode === 'bank-message' && status !== 'saved' && (
          <div className="smart-input-block" id="smart-panel-bank-message" role="tabpanel" aria-labelledby="smart-tab-bank-message">
            <label htmlFor="smart-entry-text">Mensagem do banco</label>
            <textarea id="smart-entry-text" value={input} onChange={(event) => { setInput(event.target.value); clearInterpretation() }} placeholder="Cole aqui a mensagem da transação recebida do seu banco" rows={4} />
            <p className="smart-helper">O texto é enviado apenas para montar uma sugestão para você revisar.</p>
            <button className="primary-button smart-interpret-button" type="button" onClick={interpretText} disabled={!input.trim() || status === 'loading'}><Sparkles size={16} /> Interpretar mensagem</button>
          </div>
        )}

        {entryMethod === 'smart' && mode === 'receipt' && status !== 'saved' && (
          <div className="smart-input-block receipt-input-block" id="smart-panel-receipt" role="tabpanel" aria-labelledby="smart-tab-receipt">
            <input className="sr-only" id="receipt-image" type="file" accept="image/*" capture="environment" onChange={(event) => readImage(event.target.files?.[0])} />
            <label className="receipt-picker" htmlFor="receipt-image">
              <span className="receipt-picker-icon"><FileImage size={22} /></span>
              <strong>Enviar ou fotografar comprovante</strong>
              <span>Escolha uma imagem nítida, bem iluminada e sem cortes.</span>
              <span className="receipt-picker-action"><Camera size={15} /> Escolher imagem</span>
            </label>
          </div>
        )}

        {entryMethod === 'manual' && status !== 'saved' && (
          <div className="manual-entry-body">
            <div className="manual-entry-intro"><strong>Preencha os detalhes da transação</strong><span>Revise tudo e salve quando estiver pronto.</span></div>
            <form className="transaction-form smart-fields-form manual-fields-form" onSubmit={saveManual}>
              <div className="form-row">
                <label>Valor<CurrencyInput id="manual-amount" name="amount" placeholder="0,00" required /></label>
                <label>
                  Tipo
                  <select name="kind" value={manualKind} onChange={(event) => setManualKind(event.target.value as TransactionKind)}>
                    <option value="expense">Saída</option>
                    <option value="income">Entrada</option>
                  </select>
                </label>
              </div>
              <div className="form-row">
                <label>
                  Categoria
                  <select name="categoryId" defaultValue="" required>
                    <option value="" disabled>Escolha uma categoria</option>
                    {manualCategoryOptions.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Conta
                  <select name="accountId" defaultValue={defaultAccountId} required>
                    {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
                  </select>
                </label>
              </div>
              <label>Data<input name="date" type="date" defaultValue={todayInputValue()} required /></label>
              <label>Descrição<input name="description" placeholder="Ex.: compras do mercado" required /></label>
              <button className="primary-button submit-button" type="submit" disabled={saving}>{saving ? <><LoaderCircle size={16} className="loading-spinner" /> Salvando…</> : <><Check size={16} /> Salvar transação</>}</button>
              {message && <p className="smart-form-error" role="alert">{message}</p>}
            </form>
          </div>
        )}

        {entryMethod === 'smart' && status === 'loading' && <div className="smart-state loading-state" role="status"><LoaderCircle size={21} className="loading-spinner" /><strong>{mode === 'receipt' ? 'Lendo comprovante' : 'Interpretando transação'}</strong><span>Organizando os detalhes para você revisar.</span></div>}
        {entryMethod === 'smart' && status === 'needs-detail' && <div className="smart-state issue-state" role="alert"><AlertCircle size={18} /><div><strong>Não entendi essa transação</strong><span>{message}</span></div></div>}
        {entryMethod === 'smart' && status === 'image-error' && <div className="smart-state issue-state image-issue" role="alert"><AlertCircle size={18} /><div><strong>Não consegui ler a imagem</strong><span>{message}</span></div></div>}

        {entryMethod === 'smart' && status === 'suggested' && suggestion && (
          <div className="smart-review">
            <div className="smart-review-intro"><span className="smart-sparkle"><Sparkles size={16} /></span><div><strong>Sugestão pronta para revisar</strong><span>Nada será salvo sem sua confirmação.</span></div><span className="ai-pill">IA</span></div>
            {(suggestion.confidence.category === 'low' || suggestion.confidence.account === 'low' || suggestion.confidence.description === 'low') && <div className="low-confidence-note"><AlertCircle size={14} /> Algumas informações podem estar incorretas. Confira os campos destacados.</div>}
            {correctionMessage && <p className="correction-message" role="status">Revise ou corrija os detalhes antes de salvar.</p>}
            <form className="transaction-form smart-fields-form" onSubmit={saveSuggestion}>
              <div className="form-row">
                <SmartField label="Valor (R$)" field="amount" confidence={suggestion.confidence.amount}><CurrencyInput id="smart-amount" name="amount" defaultValue={suggestion.draft.amount} placeholder="0,00" required /></SmartField>
                <SmartField label="Tipo" field="kind" confidence={suggestion.confidence.kind}>
                  <select id="smart-kind" name="kind" value={suggestedKind} onChange={(event) => setSuggestedKind(event.target.value as TransactionKind)}>
                    <option value="expense">Saída</option>
                    <option value="income">Entrada</option>
                  </select>
                </SmartField>
              </div>
              <div className="form-row">
                <SmartField label="Categoria" field="category" confidence={suggestion.confidence.category}>
                  <select id="smart-category" name="categoryId" defaultValue={suggestion.draft.categoryId ?? suggestedCategoryOptions[0]?.id ?? ''}>
                    {suggestedCategoryOptions.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </select>
                </SmartField>
                <SmartField label="Conta" field="account" confidence={suggestion.confidence.account}>
                  <select id="smart-account" name="accountId" defaultValue={suggestion.draft.accountId ?? defaultAccountId}>
                    {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
                  </select>
                </SmartField>
              </div>
              <SmartField label="Data" field="date" confidence={suggestion.confidence.date}><input id="smart-date" name="date" type="date" defaultValue={suggestion.draft.date} required /></SmartField>
              <SmartField label="Descrição" field="description" confidence={suggestion.confidence.description}><input id="smart-description" name="description" defaultValue={suggestion.draft.description} required /></SmartField>
              {suggestion.imageName && <span className="source-file-name"><FileImage size={13} /> {suggestion.imageName}</span>}
              <button type="button" className="source-toggle" onClick={() => setShowOriginal(!showOriginal)}>{showOriginal ? 'Ocultar original' : mode === 'receipt' ? 'Ver comprovante original' : mode === 'bank-message' ? 'Ver mensagem original' : 'Ver texto original'}</button>
              {showOriginal && <div className="original-source">{mode === 'receipt' && originalImage ? <img src={originalImage} alt="Comprovante original enviado" /> : <p>{input}</p>}</div>}
              <div className="smart-save-actions"><button className="secondary-button correction-button" type="button" onClick={focusCorrection}>Corrigir</button><button className="primary-button" type="submit" disabled={saving}>{saving ? <><LoaderCircle size={16} className="loading-spinner" /> Salvando…</> : <><Check size={16} /> Salvar transação</>}</button></div>
              {message && <p className="smart-form-error" role="alert">{message}</p>}
            </form>
          </div>
        )}

        {status === 'saved' && (
          <div className="smart-state success-state" role="status">
            <span className="success-check"><Check size={20} /></span>
            <strong>Transação salva</strong>
            <span>A movimentação já aparece nas suas transações.</span>
            <button type="button" className="primary-button" onClick={onClose}>Concluir</button>
          </div>
        )}
      </section>
    </div>
  )
}

function SmartField({ label, field, confidence, children }: { label: string; field: SmartEntryField; confidence: ConfidenceLevel; children: React.ReactNode }) {
  return <label className={`smart-field confidence-${confidence}`} htmlFor={`smart-${field}`}><span>{label}</span>{children}<small>{confidenceMessage(confidence)}</small></label>
}

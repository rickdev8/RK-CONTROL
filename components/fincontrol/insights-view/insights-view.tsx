'use client'

import { Bell, Check, Gauge, RefreshCw, Sparkles, TrendingUp } from 'lucide-react'
import type { InsightsPayload } from '@/lib/services/finance'
import { brl, PageHeading, Skeleton, Spinner } from '@/components/fincontrol/shared/shared'
import './insights-view.css'

type Props = {
  data: InsightsPayload | null
  loadingInsights: boolean
  onRefreshInsights: () => void
  onFeedback: (id: string, feedback: 'helpful' | 'not_helpful') => void
  question: string
  setQuestion: (value: string) => void
  answer: string
  asking: boolean
  onAsk: (event: React.FormEvent<HTMLFormElement>) => void
}

export function InsightsView({
  data,
  loadingInsights,
  onRefreshInsights,
  onFeedback,
  question,
  setQuestion,
  answer,
  asking,
  onAsk,
}: Props) {
  const insights = data?.insights ?? []
  const healthScore = data?.healthScore ?? 0

  return (
    <>
      <PageHeading
        title="Insights de IA"
        description="Uma leitura contínua e real dos padrões do seu dinheiro."
        action={
          <button type="button" className="ai-refresh-btn" onClick={onRefreshInsights} disabled={loadingInsights}>
            <RefreshCw size={14} className={loadingInsights ? 'loading-spinner' : ''} />
            {loadingInsights ? 'Analisando…' : 'Atualizar análise'}
          </button>
        }
      />
      <div className="ai-intro">
        <div className="ai-orbit">{loadingInsights || !data ? <Spinner size={22} /> : <Sparkles size={24} />}</div>
        <div style={{ flex: 1 }}>
          <span className="eyebrow">ANÁLISE DO SEU BANCO DE DADOS</span>
          {!data || loadingInsights ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
              <Skeleton width="55%" height={18} />
              <Skeleton width="85%" height={11} />
            </div>
          ) : (
            <>
              <h2>{data.headline}</h2>
              <p>{data.summary}</p>
            </>
          )}
        </div>
        <div className="ai-tag"><Sparkles size={13} /> {data?.source === 'llm' ? 'IA conectada' : 'Análise ativa'}</div>
      </div>

      <div className="insight-grid">
        {!data || loadingInsights ? (
          Array.from({ length: 3 }).map((_, idx) => (
            <article className="insight-card" key={idx} aria-busy="true">
              <div className="insight-card-top"><Skeleton width={20} height={20} radius={6} /><Skeleton width={26} height={16} radius={4} /></div>
              <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Skeleton width="72%" height={14} />
                <Skeleton width="100%" height={10} />
                <Skeleton width="84%" height={10} />
              </div>
              <div style={{ marginTop: 'auto', paddingTop: 14 }}><Skeleton width="45%" height={14} /></div>
            </article>
          ))
        ) : (
          insights.map((insight) => (
          <article className={`insight-card ${insight.kind}`} key={insight.id}>
            <div className="insight-card-top">
              <span>{insight.kind === 'saving' ? <TrendingUp size={18} /> : insight.kind === 'attention' ? <Bell size={18} /> : <Check size={18} />}</span>
              <span className="ai-pill">IA</span>
            </div>
            <h3>{insight.title}</h3>
            <p>{insight.description}</p>
            {insight.amount !== undefined && insight.amount > 0 && (
              <strong className="insight-amount">
                {brl(insight.amount)} <small>{insight.kind === 'saving' ? 'meta / impacto' : 'por mês'}</small>
              </strong>
            )}
            <div className="feedback">
              <span>Este insight foi útil?</span>
              <button
                type="button"
                disabled={insight.feedback !== null}
                onClick={() => onFeedback(insight.id, 'helpful')}
              >
                {insight.feedback === 'helpful' ? 'Útil · obrigado' : 'Útil'}
              </button>
              <button
                type="button"
                disabled={insight.feedback !== null}
                onClick={() => onFeedback(insight.id, 'not_helpful')}
              >
                {insight.feedback === 'not_helpful' ? 'Anotado' : 'Não útil'}
              </button>
            </div>
          </article>
          ))
        )}
      </div>

      <section className="ask-panel">
        <div className="ask-heading">
          <span className="ask-icon"><Sparkles size={17} /></span>
          <div><h2>Pergunte sobre seu dinheiro</h2><p>A IA consulta suas transações reais no banco para responder.</p></div>
        </div>
        <form className="ask-form" onSubmit={onAsk}>
          <input
            aria-label="Sua pergunta"
            placeholder="Ex.: quanto gastei com mercado ou transporte?"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <button className="primary-button" type="submit" disabled={asking || !question.trim()}>
            {asking ? <><Spinner size={15} /> Consultando…</> : <><Sparkles size={16} /> Perguntar</>}
          </button>
        </form>
        {asking ? (
          <div className="answer-box" role="status" aria-busy="true">
            <span className="answer-avatar"><Spinner size={14} /></span>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Skeleton width="88%" height={11} />
              <Skeleton width="62%" height={11} />
            </div>
          </div>
        ) : answer ? (
          <div className="answer-box"><span className="answer-avatar"><Sparkles size={14} /></span><p>{answer}</p></div>
        ) : (
          <div className="suggested-questions">
            <button type="button" onClick={() => setQuestion('Quanto gastei com transporte?')}>Quanto gastei com transporte?</button>
            <button type="button" onClick={() => setQuestion('Quais são minhas despesas recorrentes?')}>Quais são minhas assinaturas?</button>
          </div>
        )}
        <p className="ai-disclaimer">As respostas são baseadas nos seus registros do banco de dados.</p>
      </section>

      <section className="health-detail">
        <div className="health-icon"><Gauge size={21} /></div>
        <div>
          <h2>Índice de saúde financeira</h2>
          <p>Calculado automaticamente com base no seu equilíbrio mensal (40%), reserva disponível (35%) e consistência de economia (25%).</p>
        </div>
        <div className="health-score"><strong>{healthScore}</strong><span>/ 100</span></div>
      </section>
    </>
  )
}

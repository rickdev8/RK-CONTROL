'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Check, Eye, EyeOff, Wallet } from 'lucide-react'
import { Spinner } from '@/components/fincontrol/shared/shared'
import { ApiClientError } from '@/lib/api/client'
import { forgotPassword, login, register, resetPassword } from '@/lib/services/auth'
import './auth-flow.css'

type AuthMode = 'login' | 'register' | 'recovery' | 'reset'

export function AuthFlow() {
  const router = useRouter()
  const [mode, setMode] = useState<AuthMode>('login')
  const [resetToken, setResetToken] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showSuccess, setShowSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('reset')?.trim()
    if (token) {
      setResetToken(token)
      setMode('reset')
    }
  }, [])

  const headings: Record<AuthMode, [string, string]> = {
    login: ['Bom ter você de volta.', 'Entre para acompanhar seu dinheiro.'],
    register: ['Um começo mais consciente.', 'Crie seu espaço financeiro.'],
    recovery: ['Vamos recuperar o acesso.', 'Enviaremos um link para o seu e-mail.'],
    reset: ['Defina sua nova senha.', 'Escolha uma senha forte com letras e números.'],
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name') ?? '').trim()
    const email = String(data.get('email') ?? '').trim()
    const password = String(data.get('password') ?? '')
    const confirmPassword = String(data.get('confirmPassword') ?? '')

    if (mode !== 'reset' && !/^\S+@\S+\.\S+$/.test(email)) {
      setError('Digite um e-mail válido, como voce@exemplo.com.')
      return
    }
    if (mode === 'register' && !name) {
      setError('Informe seu nome.')
      return
    }
    if (mode !== 'recovery' && password.length < 8) {
      setError('Sua senha precisa ter pelo menos 8 caracteres.')
      return
    }
    if ((mode === 'register' || mode === 'reset') && password !== confirmPassword) {
      setError('As senhas não coincidem. Confira os dois campos.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login(email, password)
        router.push('/')
        router.refresh()
        return
      }
      if (mode === 'register') {
        await register(name, email, password)
        router.push('/')
        router.refresh()
        return
      }
      if (mode === 'reset') {
        const res = await resetPassword(resetToken, password)
        setShowSuccess(true)
        setMessage(res.message)
        window.history.replaceState({}, '', '/entrar')
        return
      }
      const res = await forgotPassword(email)
      setShowSuccess(true)
      setMessage(res.message)
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message)
      } else {
        setError('Não foi possível conectar ao servidor. Tente novamente em instantes.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-visual">
        <Link className="brand auth-brand" href="/">
          <span className="brand-mark"><Wallet size={18} /></span>
          <span>RK<span> control</span></span>
        </Link>
        <div className="auth-visual-content">
          <span className="auth-overline">CLAREZA PARA ESCOLHER</span>
          <h1>Seu dinheiro merece<br />um lugar mais claro.</h1>
          <p>Entenda seus hábitos, acompanhe o que importa e crie espaço para o que vem depois.</p>
          <div className="auth-visual-stats">
            <div><strong>12%</strong><span>de economia média</span></div>
            <i />
            <div><strong>1 lugar</strong><span>para ver tudo</span></div>
          </div>
        </div>
        <span className="auth-visual-foot">RK control · seu dinheiro, mais claro</span>
      </section>

      <section className="auth-form-side">
        <div className="auth-form-wrap">
          <Link className="auth-back" href="/"><ArrowLeft size={15} /> Voltar ao painel</Link>
          <div className="auth-heading">
            <span className="eyebrow">
              {mode === 'login'
                ? 'BEM-VINDA DE VOLTA'
                : mode === 'register'
                  ? 'COMECE POR AQUI'
                  : mode === 'reset'
                    ? 'NOVA SENHA'
                    : 'RECUPERAÇÃO DE ACESSO'}
            </span>
            <h2>{headings[mode][0]}</h2>
            <p>{headings[mode][1]}</p>
          </div>

          {!showSuccess ? (
            <form onSubmit={handleSubmit} className="auth-form" noValidate>
              {mode === 'register' && (
                <label>
                  Seu nome
                  <input name="name" placeholder="Como podemos chamar você?" autoComplete="name" required />
                </label>
              )}
              {mode !== 'reset' && (
                <label>
                  E-mail
                  <input name="email" type="email" placeholder="voce@exemplo.com" autoComplete="email" required />
                </label>
              )}
              {mode !== 'recovery' && (
                <label>
                  {mode === 'reset' ? 'Nova senha' : 'Senha'}
                  <span className="auth-password">
                    <input
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Pelo menos 8 caracteres (letras e números)"
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </span>
                </label>
              )}
              {(mode === 'register' || mode === 'reset') && (
                <label>
                  Confirme a senha
                  <input
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Digite sua senha novamente"
                    autoComplete="new-password"
                    required
                  />
                </label>
              )}
              {mode === 'login' && (
                <button
                  type="button"
                  className="auth-inline-link"
                  onClick={() => { setMode('recovery'); setError(''); setShowSuccess(false) }}
                >
                  Esqueci minha senha
                </button>
              )}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="primary-button auth-submit" type="submit" disabled={submitting}>
                {submitting ? (
                  <><Spinner size={15} /> Aguarde…</>
                ) : mode === 'login' ? (
                  'Entrar'
                ) : mode === 'register' ? (
                  'Criar minha conta'
                ) : mode === 'reset' ? (
                  'Salvar nova senha'
                ) : (
                  'Enviar link de recuperação'
                )}
              </button>
            </form>
          ) : (
            <div className="auth-success">
              <span><Check size={19} /></span>
              <p>{message}</p>
              <button
                type="button"
                className="secondary-button"
                onClick={() => { setShowSuccess(false); setMode('login') }}
              >
                Voltar para entrar
              </button>
            </div>
          )}

          {!showSuccess && (
            <div className="auth-switch">
              {mode === 'login' ? (
                <>Ainda não tem conta? <button type="button" onClick={() => { setMode('register'); setError('') }}>Criar conta</button></>
              ) : mode === 'register' ? (
                <>Já tem uma conta? <button type="button" onClick={() => { setMode('login'); setError('') }}>Entrar</button></>
              ) : (
                <button type="button" onClick={() => { setMode('login'); setError('') }}>Voltar para entrar</button>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  )
}

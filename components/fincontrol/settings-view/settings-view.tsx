'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bell, Camera, Download, KeyRound, LogOut, Monitor, Moon, ShieldAlert, Trash2, User as UserIcon } from 'lucide-react'
import { ApiClientError, type ApiUser } from '@/lib/api/client'
import {
  changePassword,
  deleteAccount,
  listSessions,
  logoutAll,
  revokeSession,
  updateProfile,
  type ActiveSession,
} from '@/lib/services/auth'
import { PageHeading, Skeleton, Spinner } from '@/components/fincontrol/shared/shared'
import './settings-view.css'

function Toggle({ icon, title, description, on, onClick }: { icon: React.ReactNode; title: string; description: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className="setting-toggle notification-toggle" role="switch" aria-checked={on} onClick={onClick}>
      <span className="setting-control-icon">{icon}</span>
      <span><strong>{title}</strong><small>{description}</small></span>
      <span className={`switch ${on ? 'on' : ''}`}><i /></span>
    </button>
  )
}

async function compressAvatar(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Falha ao ler imagem.'))
    reader.readAsDataURL(file)
  })

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Imagem inválida.'))
    el.src = dataUrl
  })

  const size = 160
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponível.')

  const minSide = Math.min(img.width, img.height)
  const sx = (img.width - minSide) / 2
  const sy = (img.height - minSide) / 2
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
  return canvas.toDataURL('image/jpeg', 0.85)
}

export function SettingsView({
  user,
  onUserUpdated,
  dark,
  budgetAlerts,
  weeklySummary,
  onToggleDark,
  onToggleBudgetAlerts,
  onToggleWeeklySummary,
  onExportData,
  onLogout,
  onSessionEnded,
}: {
  user: ApiUser
  onUserUpdated: (user: ApiUser) => void
  dark: boolean
  budgetAlerts: boolean
  weeklySummary: boolean
  onToggleDark: () => void
  onToggleBudgetAlerts: () => void
  onToggleWeeklySummary: () => void
  onExportData: () => void
  onLogout: () => void
  onSessionEnded: () => void
}) {
  const [name, setName] = useState(user.name)
  const [currency, setCurrency] = useState(user.currency)
  const [profileMsg, setProfileMsg] = useState('')
  const [profileErr, setProfileErr] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordMsg, setPasswordMsg] = useState('')
  const [passwordErr, setPasswordErr] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  const [sessions, setSessions] = useState<ActiveSession[]>([])
  const [loadingSessions, setLoadingSessions] = useState(false)

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteErr, setDeleteErr] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true)
    try {
      setSessions(await listSessions())
    } finally {
      setLoadingSessions(false)
    }
  }, [])

  useEffect(() => {
    void loadSessions()
  }, [loadSessions])

  async function handleAvatarChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setProfileMsg('')
    setProfileErr('')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setProfileErr('Use uma imagem PNG, JPG ou WebP.')
      return
    }
    setSavingProfile(true)
    try {
      const avatarUrl = await compressAvatar(file)
      const updated = await updateProfile({ avatarUrl })
      onUserUpdated(updated)
      setProfileMsg('Foto de perfil atualizada.')
    } catch (err) {
      setProfileErr(err instanceof ApiClientError ? err.message : 'Não foi possível atualizar a foto.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleRemoveAvatar() {
    setSavingProfile(true)
    setProfileMsg('')
    setProfileErr('')
    try {
      const updated = await updateProfile({ avatarUrl: null })
      onUserUpdated(updated)
      setProfileMsg('Foto removida.')
    } catch (err) {
      setProfileErr(err instanceof ApiClientError ? err.message : 'Não foi possível remover a foto.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleSaveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setProfileMsg('')
    setProfileErr('')
    if (!name.trim()) {
      setProfileErr('Informe seu nome.')
      return
    }
    setSavingProfile(true)
    try {
      const updated = await updateProfile({ name: name.trim(), currency })
      onUserUpdated(updated)
      setProfileMsg('Dados do perfil atualizados.')
    } catch (err) {
      setProfileErr(err instanceof ApiClientError ? err.message : 'Não foi possível salvar o perfil.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPasswordMsg('')
    setPasswordErr('')
    if (newPassword.length < 8) {
      setPasswordErr('A nova senha precisa ter pelo menos 8 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordErr('As novas senhas não coincidem.')
      return
    }
    setSavingPassword(true)
    try {
      const res = await changePassword(currentPassword, newPassword)
      setPasswordMsg(res.message)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      window.setTimeout(onSessionEnded, 1400)
    } catch (err) {
      setPasswordErr(err instanceof ApiClientError ? err.message : 'Não foi possível alterar a senha.')
    } finally {
      setSavingPassword(false)
    }
  }

  async function handleDeleteAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setDeleteErr('')
    if (!deletePassword) {
      setDeleteErr('Digite sua senha para confirmar.')
      return
    }
    setDeletingAccount(true)
    try {
      await deleteAccount(deletePassword)
      onSessionEnded()
    } catch (err) {
      setDeleteErr(err instanceof ApiClientError ? err.message : 'Não foi possível excluir a conta.')
    } finally {
      setDeletingAccount(false)
    }
  }

  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'RK'

  return (
    <>
      <PageHeading title="Configurações" description="Ajuste seu perfil, segurança e preferências." />
      <div className="settings-layout">
        <section className="settings-section">
          <h2><UserIcon size={14} style={{ display: 'inline', marginRight: 6 }} />Perfil e foto</h2>
          <p>Personalize como você aparece no RK control.</p>
          <div className="settings-avatar-row">
            <div className="settings-avatar-preview">
              {user.avatarUrl ? <img src={user.avatarUrl} alt={`Foto de ${user.name}`} /> : initials}
            </div>
            <div className="settings-avatar-actions">
              <label className="secondary-button" style={{ margin: 0, cursor: 'pointer', flexDirection: 'row' }}>
                <Camera size={14} /> Alterar foto
                <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleAvatarChange} />
              </label>
              {user.avatarUrl && (
                <button type="button" className="secondary-button" disabled={savingProfile} onClick={handleRemoveAvatar}>
                  Remover foto
                </button>
              )}
            </div>
          </div>
          <form onSubmit={handleSaveProfile}>
            <div className="settings-grid-2">
              <label>
                Nome completo
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
              </label>
              <label>
                Moeda principal
                <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  <option value="BRL">Real brasileiro (BRL)</option>
                  <option value="USD">Dólar americano (USD)</option>
                  <option value="EUR">Euro (EUR)</option>
                </select>
              </label>
            </div>
            <label>
              E-mail
              <input value={user.email} disabled />
            </label>
            <button type="submit" className="primary-button" disabled={savingProfile}>
              {savingProfile ? <><Spinner size={14} /> Salvando…</> : 'Salvar perfil'}
            </button>
            {profileMsg && <p className="settings-feedback" role="status">{profileMsg}</p>}
            {profileErr && <p className="settings-error" role="alert">{profileErr}</p>}
          </form>
        </section>

        <section className="settings-section">
          <h2>Aparência e notificações</h2>
          <p>Escolha o tema e quais avisos deseja receber.</p>
          <Toggle icon={<Moon size={15} />} title="Tema escuro" description="Reduz o brilho da tela em ambientes escuros." on={dark} onClick={onToggleDark} />
          <Toggle icon={<Bell size={15} />} title="Alertas de orçamento" description="Avisar quando um limite estiver perto de acabar." on={budgetAlerts} onClick={onToggleBudgetAlerts} />
          <Toggle icon={<Bell size={15} />} title="Resumo semanal" description="Receber um resumo das suas movimentações." on={weeklySummary} onClick={onToggleWeeklySummary} />
        </section>

        <section className="settings-section">
          <h2><KeyRound size={14} style={{ display: 'inline', marginRight: 6 }} />Redefinir senha</h2>
          <p>Ao alterar a senha, todas as sessões ativas serão encerradas por segurança.</p>
          <form onSubmit={handleChangePassword}>
            <label>
              Senha atual
              <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" required />
            </label>
            <div className="settings-grid-2">
              <label>
                Nova senha
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Mínimo 8 caracteres (letras e números)" autoComplete="new-password" required />
              </label>
              <label>
                Confirmar nova senha
                <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" required />
              </label>
            </div>
            <button type="submit" className="primary-button" disabled={savingPassword}>
              {savingPassword ? <><Spinner size={14} /> Atualizando…</> : 'Atualizar senha'}
            </button>
            {passwordMsg && <p className="settings-feedback" role="status">{passwordMsg}</p>}
            {passwordErr && <p className="settings-error" role="alert">{passwordErr}</p>}
          </form>
        </section>

        <section className="settings-section">
          <h2><Monitor size={14} style={{ display: 'inline', marginRight: 6 }} />Sessões ativas</h2>
          <p>Dispositivos conectados à sua conta neste momento.</p>
          <div className="sessions-list">
            {loadingSessions && sessions.length === 0 ? (
              Array.from({ length: 2 }).map((_, idx) => (
                <div className="session-row" key={idx} aria-busy="true">
                  <div className="session-copy" style={{ flex: 1, gap: 6 }}>
                    <Skeleton width="55%" height={12} />
                    <Skeleton width="38%" height={10} />
                  </div>
                </div>
              ))
            ) : (
              sessions.map((s) => (
                <div className="session-row" key={s.id}>
                  <div className="session-copy">
                    <strong>
                      {s.userAgent ? s.userAgent.slice(0, 64) : 'Navegador desconhecido'}
                      {s.current && <span className="session-badge">Sessão atual</span>}
                    </strong>
                    <span>
                      IP: {s.ip || '—'} · Criada em {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(s.createdAt))}
                    </span>
                  </div>
                  {!s.current && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={async () => {
                        await revokeSession(s.id)
                        await loadSessions()
                      }}
                    >
                      Encerrar
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          <div className="settings-actions-row">
            <button type="button" className="secondary-button" onClick={onLogout}>
              <LogOut size={14} /> Sair deste dispositivo
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={async () => {
                await logoutAll()
                onSessionEnded()
              }}
            >
              Encerrar todas as sessões
            </button>
          </div>
        </section>

        <section className="settings-section danger-zone">
          <h2><ShieldAlert size={14} style={{ display: 'inline', marginRight: 6 }} />Dados e conta</h2>
          <p>Exporte seu histórico em CSV ou exclua sua conta permanentemente.</p>
          <div className="settings-actions-row">
            <button type="button" className="secondary-button" onClick={onExportData}>
              <Download size={14} /> Exportar todos os dados (CSV)
            </button>
            <button type="button" className="danger-button" onClick={() => setDeleteConfirmOpen(!deleteConfirmOpen)}>
              <Trash2 size={14} /> Excluir minha conta
            </button>
          </div>
          {deleteConfirmOpen && (
            <form onSubmit={handleDeleteAccount} style={{ marginTop: 14 }}>
              <label>
                Confirme sua senha para excluir permanentemente
                <input type="password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} required />
              </label>
              <button type="submit" className="danger-button" disabled={deletingAccount}>
                {deletingAccount ? <><Spinner size={14} /> Excluindo…</> : 'Confirmar exclusão permanente'}
              </button>
              {deleteErr && <p className="settings-error" role="alert">{deleteErr}</p>}
            </form>
          )}
        </section>
      </div>
    </>
  )
}

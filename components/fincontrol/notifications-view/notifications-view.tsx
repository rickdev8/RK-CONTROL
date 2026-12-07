'use client'

import { Bell, Check, Target, TrendingUp } from 'lucide-react'
import type { AppNotification } from '@/lib/types'
import { PageHeading } from '@/components/fincontrol/shared/shared'
import './notifications-view.css'

function iconForType(type: AppNotification['type']) {
  if (type === 'GOAL_PROGRESS') return Target
  if (type === 'INSIGHT') return TrendingUp
  return Bell
}

function formatWhen(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(new Date(iso))
}

export function NotificationsView({
  notifications,
  allRead,
  onMarkAllRead,
}: {
  notifications: AppNotification[]
  allRead: boolean
  onMarkAllRead: () => void
}) {
  return (
    <>
      <PageHeading
        title="Notificações"
        description="Avisos sobre seus orçamentos, metas e hábitos."
        action={
          <button type="button" className="secondary-button" onClick={onMarkAllRead} disabled={allRead || notifications.length === 0}>
            <Check size={16} /> Marcar tudo como lido
          </button>
        }
      />
      {allRead && notifications.length > 0 && (
        <p className="notification-read-status" role="status"><Check size={13} /> Tudo certo, você leu todas as notificações.</p>
      )}
      <section className="panel notification-list">
        {notifications.length === 0 ? (
          <div className="notification-item"><div className="notification-item-copy"><p>Nenhuma notificação por enquanto.</p></div></div>
        ) : (
          notifications.map((item) => {
            const Icon = iconForType(item.type)
            const isRead = allRead || Boolean(item.readAt)
            return (
              <article className={`notification-item ${isRead ? 'read' : ''}`} key={item.id}>
                <span className="notification-item-icon"><Icon size={17} /></span>
                <div className="notification-item-copy">
                  <span>{formatWhen(item.createdAt)}</span>
                  <h2>{item.title}</h2>
                  <p>{item.body}</p>
                </div>
                {!isRead && <span className="notification-unread-dot" aria-label="Não lida" />}
              </article>
            )
          })
        )}
      </section>
    </>
  )
}

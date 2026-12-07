import { apiFetch, refreshSession, setAccessToken, type ApiUser, type AuthSession } from '@/lib/api/client'

export type ActiveSession = {
  id: string
  ip: string | null
  userAgent: string | null
  lastUsedAt: string | null
  createdAt: string
  expiresAt: string
  current: boolean
}

export async function login(email: string, password: string): Promise<AuthSession> {
  const session = await apiFetch<AuthSession>('/auth/login', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ email, password }),
  })
  setAccessToken(session.accessToken)
  return session
}

export async function register(name: string, email: string, password: string): Promise<AuthSession> {
  const session = await apiFetch<AuthSession>('/auth/register', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ name, email, password }),
  })
  setAccessToken(session.accessToken)
  return session
}

export async function forgotPassword(email: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ email }),
  })
}

export async function resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    auth: false,
    body: JSON.stringify({ token, newPassword }),
  })
}

export async function logout(): Promise<void> {
  try {
    await apiFetch<void>('/auth/logout', { method: 'POST', retryOn401: false })
  } finally {
    setAccessToken(null)
  }
}

export async function logoutAll(): Promise<void> {
  try {
    await apiFetch<void>('/auth/logout-all', { method: 'POST' })
  } finally {
    setAccessToken(null)
  }
}

export async function restoreSession(): Promise<ApiUser | null> {
  const session = await refreshSession()
  return session?.user ?? null
}

export async function updateProfile(payload: {
  name?: string
  avatarUrl?: string | null
  currency?: string
  locale?: string
}): Promise<ApiUser> {
  return apiFetch<ApiUser>('/users/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function updatePreferences(prefs: {
  theme?: 'LIGHT' | 'DARK' | 'SYSTEM'
  budgetAlerts?: boolean
  weeklySummary?: boolean
}): Promise<ApiUser> {
  return apiFetch<ApiUser>('/users/me/preferences', {
    method: 'PATCH',
    body: JSON.stringify(prefs),
  })
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  })
}

export async function listSessions(): Promise<ActiveSession[]> {
  return apiFetch<ActiveSession[]>('/auth/sessions')
}

export async function revokeSession(id: string): Promise<void> {
  await apiFetch<void>(`/auth/sessions/${id}`, { method: 'DELETE' })
}

export async function deleteAccount(password: string): Promise<void> {
  try {
    await apiFetch<void>('/users/me', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    })
  } finally {
    setAccessToken(null)
  }
}

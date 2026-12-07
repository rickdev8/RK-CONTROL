export type ApiUser = {
  id: string
  email: string
  name: string
  avatarUrl: string | null
  role: 'USER' | 'ADMIN'
  theme: 'LIGHT' | 'DARK' | 'SYSTEM'
  budgetAlerts: boolean
  weeklySummary: boolean
  currency: string
  locale: string
  emailVerified: boolean
  createdAt: string
}

export type AuthSession = {
  user: ApiUser
  accessToken: string
  expiresIn: number
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message)
    this.name = 'ApiClientError'
  }
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api/v1'

let accessToken: string | null = null
let refreshInFlight: Promise<AuthSession | null> | null = null

export function getAccessToken() {
  return accessToken
}

export function setAccessToken(token: string | null) {
  accessToken = token
}

export async function refreshSession(): Promise<AuthSession | null> {
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!response.ok) {
        accessToken = null
        return null
      }
      const json = (await response.json()) as { data: AuthSession }
      accessToken = json.data.accessToken
      return json.data
    } catch {
      accessToken = null
      return null
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}

type FetchOptions = RequestInit & { auth?: boolean; retryOn401?: boolean }

export async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { auth = true, retryOn401 = true, headers, body, ...rest } = options
  const requestHeaders = new Headers(headers)

  if (body && !(body instanceof FormData) && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json')
  }
  if (auth && accessToken) {
    requestHeaders.set('Authorization', `Bearer ${accessToken}`)
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    body,
    headers: requestHeaders,
    credentials: 'include',
  })

  if (response.status === 401 && auth && retryOn401) {
    const refreshed = await refreshSession()
    if (refreshed) {
      return apiFetch<T>(path, { ...options, retryOn401: false })
    }
  }

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    if (!response.ok) {
      throw new ApiClientError(response.status, 'HTTP_ERROR', 'Erro ao comunicar com o servidor.')
    }
    return (await response.text()) as T
  }

  const json = (await response.json()) as {
    data?: T
    error?: { code?: string; message?: string; details?: unknown }
  }

  if (!response.ok) {
    throw new ApiClientError(
      response.status,
      json.error?.code ?? 'API_ERROR',
      json.error?.message ?? 'Ocorreu um erro na requisição.',
      json.error?.details,
    )
  }

  return json.data as T
}

export function apiBaseUrl() {
  return API_BASE
}

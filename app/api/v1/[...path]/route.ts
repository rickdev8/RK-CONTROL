import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function getBackendOrigin(): string | null {
  const raw = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL || '').trim().replace(/\/+$/, '')
  if (raw) return raw
  if (process.env.NODE_ENV !== 'production') return 'http://127.0.0.1:3333'
  return null
}

async function proxy(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const backendOrigin = getBackendOrigin()
  if (!backendOrigin) {
    return NextResponse.json(
      {
        error: {
          code: 'BACKEND_URL_MISSING',
          message: 'Variável BACKEND_URL não configurada no ambiente da Vercel.',
        },
      },
      { status: 503 },
    )
  }

  const { path } = await context.params
  const targetUrl = `${backendOrigin}/api/v1/${path.join('/')}${req.nextUrl.search}`

  const headers = new Headers()
  for (const name of ['authorization', 'cookie', 'content-type', 'accept', 'x-request-id']) {
    const value = req.headers.get(name)
    if (value) headers.set(name, value)
  }

  const method = req.method
  const hasBody = method !== 'GET' && method !== 'HEAD'
  const body = hasBody ? await req.arrayBuffer() : undefined

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body,
      redirect: 'manual',
    })

    const resHeaders = new Headers()
    for (const name of ['content-type', 'content-disposition', 'cache-control', 'pragma', 'x-request-id']) {
      const value = upstream.headers.get(name)
      if (value) resHeaders.set(name, value)
    }

    // Preserva todos os headers Set-Cookie (ex.: rk_refresh_token HttpOnly)
    const setCookies = upstream.headers.getSetCookie?.() ?? []
    for (const cookie of setCookies) {
      resHeaders.append('set-cookie', cookie)
    }

    return new NextResponse(upstream.status === 204 ? null : upstream.body, {
      status: upstream.status,
      headers: resHeaders,
    })
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'BACKEND_UNREACHABLE',
          message: 'Não foi possível alcançar o servidor backend configurado em BACKEND_URL.',
        },
      },
      { status: 502 },
    )
  }
}

export const GET = proxy
export const POST = proxy
export const PUT = proxy
export const PATCH = proxy
export const DELETE = proxy
export const OPTIONS = proxy

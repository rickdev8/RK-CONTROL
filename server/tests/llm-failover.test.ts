import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

process.env.LLM_BASE_URL = 'https://example-llm.test/v1'
process.env.LLM_MODEL = 'gemini-3.6-flash'

const { callChatCompletion, resetLlmKeyPoolState } = await import('../src/modules/insights/llm.client.js')

describe('LLM multi-key failover', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    resetLlmKeyPoolState()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
  })

  it('fails over to the next key on 429 and skips the exhausted key on subsequent calls', async () => {
    const usedHeaders: string[] = []
    globalThis.fetch = vi.fn(async (_url, init) => {
      const auth = String((init?.headers as Record<string, string>)?.Authorization ?? '')
      usedHeaders.push(auth)
      if (auth === 'Bearer key-1') {
        return new Response(JSON.stringify({ error: 'rate limit' }), { status: 429 })
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"answer":"ok"}' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as typeof fetch

    const first = await callChatCompletion([{ role: 'user', content: 'oi' }], {
      keysOverride: ['key-1', 'key-2', 'key-3'],
    })
    expect(first).toBe('{"answer":"ok"}')
    expect(usedHeaders).toEqual(['Bearer key-1', 'Bearer key-2'])

    // Próxima chamada pula key-1 (em cooldown) e vai direto para key-3 (round-robin).
    const second = await callChatCompletion([{ role: 'user', content: 'oi 2' }], {
      keysOverride: ['key-1', 'key-2', 'key-3'],
    })
    expect(second).toBe('{"answer":"ok"}')
    expect(usedHeaders).toEqual(['Bearer key-1', 'Bearer key-2', 'Bearer key-3'])
  })
})

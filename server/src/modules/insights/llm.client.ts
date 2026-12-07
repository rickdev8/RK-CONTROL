import { env, getLlmApiKeys } from '../../config/env.js'
import { logger } from '../../config/logger.js'

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

/**
 * Controle de rotação e cooldown por índice de chave.
 * Quando uma chave atinge cota/rate-limit (429/402) ou falha de auth (401/403),
 * ela entra em cooldown e o cliente tenta automaticamente a próxima chave do pool.
 */
const keyCooldownUntil = new Map<number, number>()
let roundRobinCursor = 0

export function resetLlmKeyPoolState(): void {
  keyCooldownUntil.clear()
  roundRobinCursor = 0
}

function getOrderedKeyIndices(totalKeys: number): number[] {
  const now = Date.now()
  const active: number[] = []
  const cooling: number[] = []

  for (let offset = 0; offset < totalKeys; offset++) {
    const idx = (roundRobinCursor + offset) % totalKeys
    const until = keyCooldownUntil.get(idx) ?? 0
    if (until <= now) active.push(idx)
    else cooling.push(idx)
  }

  // Prioriza chaves fora de cooldown; se todas estiverem em cooldown, tenta a que expira antes.
  if (active.length > 0) return active
  return cooling.sort((a, b) => (keyCooldownUntil.get(a) ?? 0) - (keyCooldownUntil.get(b) ?? 0)).slice(0, 1)
}

function markKeyCooldown(index: number, status: number): void {
  const ms = status === 401 || status === 403 ? 5 * 60 * 1000 : status === 429 || status === 402 ? 60 * 1000 : 15 * 1000
  keyCooldownUntil.set(index, Date.now() + ms)
  logger.warn({ keyIndex: index, status, cooldownSec: Math.round(ms / 1000) }, 'chave de IA em cooldown; tentando próxima')
}

export function isLlmConfigured(): boolean {
  return Boolean(env.LLM_BASE_URL && getLlmApiKeys().length > 0)
}

/**
 * Cliente OpenAI-compatible (`/chat/completions`) com failover automático entre múltiplas chaves
 * (`LLM_API_KEYS` / `LLM_API_KEY`). Nunca loga o valor das chaves.
 */
export async function callChatCompletion(
  messages: ChatMessage[],
  opts: { json?: boolean; temperature?: number; maxTokens?: number; keysOverride?: string[] } = {},
): Promise<string | null> {
  const keys = opts.keysOverride ?? getLlmApiKeys()
  if (!env.LLM_BASE_URL || keys.length === 0) return null

  const endpoint = env.LLM_BASE_URL.endsWith('/chat/completions')
    ? env.LLM_BASE_URL
    : `${env.LLM_BASE_URL}/chat/completions`

  const modelsToTry = [env.LLM_MODEL]
  if (env.LLM_FALLBACK_MODEL && env.LLM_FALLBACK_MODEL !== env.LLM_MODEL) {
    modelsToTry.push(env.LLM_FALLBACK_MODEL)
  }

  for (const model of modelsToTry) {
    const order = getOrderedKeyIndices(keys.length)

    for (const idx of order) {
      const apiKey = keys[idx]!
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          signal: AbortSignal.timeout(env.LLM_TIMEOUT_MS),
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages,
            temperature: opts.temperature ?? 0.3,
            max_tokens: opts.maxTokens ?? 700,
          }),
        })

        if (!response.ok) {
          // 503 indica sobrecarga do modelo específico: pula logo para o modelo fallback sem queimar todas as chaves.
          if (response.status === 503 && model !== modelsToTry[modelsToTry.length - 1]) {
            logger.warn({ model, status: 503 }, 'modelo sobrecarregado (503); tentando modelo fallback')
            break
          }
          if ([401, 402, 403, 429].includes(response.status) || response.status >= 500) {
            markKeyCooldown(idx, response.status)
            continue
          }
          logger.warn({ status: response.status, keyIndex: idx, model, endpoint }, 'LLM gateway retornou erro HTTP')
          return null
        }

        const json = (await response.json()) as {
          choices?: Array<{ message?: { content?: string | null } }>
        }
        const content = json.choices?.[0]?.message?.content?.trim()
        if (content) {
          roundRobinCursor = (idx + 1) % keys.length
          return content
        }
      } catch (error) {
        markKeyCooldown(idx, 504)
        logger.warn({ err: (error as Error)?.message, keyIndex: idx, model, endpoint }, 'falha/timeout na chave de IA')
      }
    }
  }

  return null
}

export function extractJsonObject<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T
  } catch {
    const match = raw.match(/\{[\s\S]*\}/)
    if (!match) return null
    try {
      return JSON.parse(match[0]) as T
    } catch {
      return null
    }
  }
}

/** Gera embeddings via `/v1/embeddings` (OpenAI-compatible) com failover de chaves. */
export async function callEmbeddings(inputs: string[], timeoutMs = 4000): Promise<number[][] | null> {
  const keys = getLlmApiKeys()
  if (!env.LLM_BASE_URL || keys.length === 0 || inputs.length === 0) return null

  const base = env.LLM_BASE_URL.replace(/\/chat\/completions$/, '')
  const endpoint = `${base}/embeddings`
  const order = getOrderedKeyIndices(keys.length)

  for (const idx of order) {
    const apiKey = keys[idx]!
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model: 'auto', input: inputs }),
      })
      if (!response.ok) {
        if ([401, 402, 403, 429].includes(response.status) || response.status >= 500) {
          markKeyCooldown(idx, response.status)
          continue
        }
        return null
      }
      const json = (await response.json()) as { data?: Array<{ embedding: number[]; index: number }> }
      if (!json.data?.length) return null
      return [...json.data].sort((a, b) => a.index - b.index).map((item) => item.embedding)
    } catch {
      continue
    }
  }

  return null
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i++) {
    const va = a[i]!
    const vb = b[i]!
    dot += va * vb
    normA += va * va
    normB += vb * vb
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  return denom > 0 ? dot / denom : 0
}

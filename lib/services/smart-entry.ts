import { apiFetch } from '@/lib/api/client'
import type { ConfidenceLevel, SmartEntryField, SmartEntryMode, SmartEntryResponse } from '@/lib/types'

type BackendSmartResponse =
  | { status: 'needs-detail'; message: string }
  | {
      status: 'suggested'
      draft: {
        description: string
        amount: number
        kind: 'INCOME' | 'EXPENSE'
        occurredOn: string
        categoryId: string | null
        categoryName: string | null
        accountId: string | null
        accountName: string | null
      }
      confidence: Record<SmartEntryField, ConfidenceLevel>
      sourceText?: string
      imageName?: string
    }

function mapSuggestion(res: BackendSmartResponse): SmartEntryResponse {
  if (res.status !== 'suggested') return res
  const kind = res.draft.kind === 'INCOME' ? 'income' : 'expense'
  return {
    status: 'suggested',
    draft: {
      description: res.draft.description,
      amount: res.draft.amount,
      kind,
      date: res.draft.occurredOn,
      category: res.draft.categoryName ?? (kind === 'income' ? 'Renda extra' : 'Alimentação'),
      categoryId: res.draft.categoryId,
      categoryColor: kind === 'income' ? '#167A68' : '#D59A45',
      categoryIcon: kind === 'income' ? '↗' : '♨',
      account: res.draft.accountName ?? 'Conta principal',
      accountId: res.draft.accountId ?? undefined,
    },
    confidence: res.confidence,
    sourceText: res.sourceText,
    imageName: res.imageName,
  }
}

export async function interpretSmartEntry(text: string, mode: Exclude<SmartEntryMode, 'receipt'>): Promise<SmartEntryResponse> {
  if (!text.trim()) {
    return { status: 'needs-detail', message: 'O que você comprou ou recebeu? Escreva uma frase com valor e descrição.' }
  }
  const res = await apiFetch<BackendSmartResponse>('/smart-entry/interpret-text', {
    method: 'POST',
    body: JSON.stringify({ text, mode }),
  })
  return mapSuggestion(res)
}

export async function interpretReceipt(file: { name: string; type: string; size: number }): Promise<SmartEntryResponse> {
  if (!file.type.startsWith('image/') || file.size < 1024 || file.size > 12 * 1024 * 1024) {
    return {
      status: 'image-error',
      message: 'Não consegui ler esta imagem. Tente uma foto nítida, bem iluminada, sem cortes e com até 12 MB.',
    }
  }
  const res = await apiFetch<BackendSmartResponse>('/smart-entry/interpret-receipt', {
    method: 'POST',
    body: JSON.stringify({ fileName: file.name, mimeType: file.type, sizeBytes: file.size }),
  })
  return mapSuggestion(res)
}

export function confidenceMessage(level: ConfidenceLevel) {
  if (level === 'low') return 'Confiança baixa · confira este campo'
  if (level === 'medium') return 'Inferido pela IA · revise se necessário'
  return 'Inferido pela IA'
}

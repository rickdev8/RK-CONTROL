import { TransactionKind } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../../config/prisma.js'
import { todayDateOnly } from '../../shared/money.js'

export const interpretTextSchema = z.object({
  text: z.string().trim().min(1, 'Escreva uma frase com valor e descrição.').max(2000),
  mode: z.enum(['write', 'bank-message']).default('write'),
})

export const interpretReceiptSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().regex(/^image\//, 'Envie uma imagem válida (JPG, PNG, WebP...).'),
  sizeBytes: z.number().int().min(1024, 'Arquivo muito pequeno.').max(12 * 1024 * 1024, 'Imagem deve ter até 12 MB.'),
})

type ConfidenceLevel = 'high' | 'medium' | 'low'

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function parseAmount(text: string): number | null {
  const match = text.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i)
  if (!match?.[1]) return null
  const raw = match[1]
  let normalized: string
  if (raw.includes(',')) {
    normalized = raw.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(raw)) {
    normalized = raw.replace(/\./g, '')
  } else {
    normalized = raw
  }
  const amount = Number(normalized)
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : null
}

function shiftDays(isoDate: string, delta: number): string {
  const date = new Date(`${isoDate}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + delta)
  return date.toISOString().slice(0, 10)
}

export async function interpretText(userId: string, text: string) {
  const amount = parseAmount(text)
  if (amount === null) {
    return {
      status: 'needs-detail' as const,
      message: 'Qual foi o valor da transação? Inclua o valor, por exemplo: “gastei 45 no mercado”.',
    }
  }

  const [userCategories, userAccounts] = await Promise.all([
    prisma.category.findMany({ where: { userId, archivedAt: null } }),
    prisma.account.findMany({ where: { userId, archivedAt: null } }),
  ])

  const normalized = normalizeText(text)
  const incomePattern = /\b(recebi|salario|renda|pix recebido|entrou|deposito)\b/
  const kind: TransactionKind = incomePattern.test(normalized) ? TransactionKind.INCOME : TransactionKind.EXPENSE

  const expenseMatchers: Array<[RegExp, string]> = [
    [/mercado|mercadinho|supermercado/, 'Mercado'],
    [/aluguel|condominio|moradia/, 'Moradia'],
    [/uber|99\b|metro|onibus|taxi|combustivel|transporte/, 'Transporte'],
    [/restaurante|almoco|jantar|cafe|delivery|lanche|ifood/, 'Alimentação'],
    [/spotify|netflix|assinatura|streaming/, 'Assinaturas'],
    [/farmacia|medico|consulta|saude/, 'Saúde'],
    [/internet|conta de luz|conta de agua|energia/, 'Casa'],
  ]
  const incomeMatchers: Array<[RegExp, string]> = [
    [/salario|folha|pagamento/, 'Salário'],
    [/pix/, 'Pix'],
    [/reembolso|estorno/, 'Reembolso'],
    [/freelance|renda extra|servico/, 'Renda extra'],
  ]

  const matchedCategoryName = (kind === TransactionKind.INCOME ? incomeMatchers : expenseMatchers).find(([re]) =>
    re.test(normalized),
  )?.[1]

  const matchedCategory =
    userCategories.find((c) => c.kind === kind && normalizeText(c.name) === normalizeText(matchedCategoryName ?? '')) ??
    userCategories.find((c) => c.kind === kind) ??
    null

  const matchedAccount =
    (/cartao|credito|debito/.test(normalized)
      ? userAccounts.find((a) => /cartao|credito/i.test(normalizeText(a.name)))
      : /dinheiro|especie|carteira/.test(normalized)
        ? userAccounts.find((a) => /carteira|dinheiro/i.test(normalizeText(a.name)))
        : userAccounts[0]) ?? userAccounts[0]

  const today = todayDateOnly()
  const occurredOn = /\bontem\b/.test(normalized) ? shiftDays(today, -1) : today

  const confidence: Record<'amount' | 'kind' | 'category' | 'date' | 'account' | 'description', ConfidenceLevel> = {
    amount: 'high',
    kind: incomePattern.test(normalized) || /\b(gastei|paguei|comprei)\b/.test(normalized) ? 'high' : 'medium',
    category: matchedCategoryName ? 'high' : 'low',
    date: /\b(hoje|ontem)\b/.test(normalized) ? 'high' : 'medium',
    account: /cartao|credito|debito|dinheiro|especie|carteira/.test(normalized) ? 'high' : 'low',
    description: matchedCategoryName ? 'medium' : 'low',
  }

  const description = matchedCategoryName
    ? kind === TransactionKind.INCOME
      ? `Entrada · ${matchedCategoryName}`
      : matchedCategoryName
    : text.trim().slice(0, 48)

  return {
    status: 'suggested' as const,
    draft: {
      description,
      amount,
      kind,
      occurredOn,
      categoryId: matchedCategory?.id ?? null,
      categoryName: matchedCategory?.name ?? null,
      accountId: matchedAccount?.id ?? null,
      accountName: matchedAccount?.name ?? null,
    },
    confidence,
    sourceText: text,
  }
}

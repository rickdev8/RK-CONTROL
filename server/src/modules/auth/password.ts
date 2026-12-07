import argon2 from 'argon2'

// Parâmetros OWASP 2024 para Argon2id (m=19 MiB, t=2, p=1).
const options = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1, raw: false } as const

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, options)
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password)
  } catch {
    return false
  }
}

export function needsRehash(hash: string): boolean {
  return argon2.needsRehash(hash, options)
}

/**
 * Hash fixo usado quando o e-mail não existe, para que o tempo de resposta do login
 * seja equivalente e não revele quais e-mails estão cadastrados (timing attack).
 */
let dummyHash: Promise<string> | undefined
export function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword('dummy-password-for-timing-equalization')
  return dummyHash
}

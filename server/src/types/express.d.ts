import type { Role } from '@prisma/client'

declare global {
  namespace Express {
    interface Request {
      /** Usuário autenticado (preenchido pelo middleware `authenticate`). */
      user?: { id: string; email: string; role: Role; sessionId: string }
    }
  }
}

export {}

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'INVALID_CREDENTIALS'
  | 'TOKEN_EXPIRED'
  | 'ACCOUNT_LOCKED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'SERVICE_UNAVAILABLE'

/**
 * Erro operacional (esperado). Mensagens são seguras para exibir ao usuário final.
 * Erros não-AppError são tratados como 500 e têm seus detalhes ocultados.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message)
    this.name = 'AppError'
  }

  static badRequest(message: string, details?: unknown) {
    return new AppError(400, 'BAD_REQUEST', message, details)
  }
  static unauthorized(message = 'Autenticação necessária.') {
    return new AppError(401, 'UNAUTHORIZED', message)
  }
  static forbidden(message = 'Você não tem permissão para esta ação.') {
    return new AppError(403, 'FORBIDDEN', message)
  }
  static notFound(resource = 'Recurso') {
    return new AppError(404, 'NOT_FOUND', `${resource} não encontrado.`)
  }
  static conflict(message: string) {
    return new AppError(409, 'CONFLICT', message)
  }
}

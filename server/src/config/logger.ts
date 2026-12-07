import { pino } from 'pino'
import { env, isProduction, isTest } from './env.js'

export const logger = pino({
  level: isTest ? 'silent' : env.LOG_LEVEL,
  base: { service: 'rk-control-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  // Nunca registrar segredos, senhas ou tokens.
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.newPassword',
      '*.currentPassword',
      '*.token',
      '*.refreshToken',
      '*.accessToken',
      '*.resetUrl',
    ],
    censor: '[REDACTED]',
  },
  ...(isProduction || isTest
    ? {}
    : { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname,service' } } }),
})

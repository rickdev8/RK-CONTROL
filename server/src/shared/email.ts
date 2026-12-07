import { env, isProduction } from '../config/env.js'
import { logger } from '../config/logger.js'

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * Envia e-mail transacional via Resend API (`https://api.resend.com/emails`).
 * Sem dependência de SDK externo; falha segura sem expor tokens em logs de produção.
 */
export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<boolean> {
  if (!env.RESEND_API_KEY) {
    if (!isProduction) {
      logger.info({ to, resetUrl }, 'RESEND_API_KEY não configurada — link de recuperação (dev)')
    } else {
      logger.error({ to }, 'RESEND_API_KEY não configurada em produção — e-mail de recuperação não enviado')
    }
    return false
  }

  const safeUrl = escapeHtml(resetUrl)
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 520px; margin: 0 auto; color: #172a2b;">
      <h2 style="color: #167a68; margin-bottom: 12px;">RK control</h2>
      <p>Recebemos um pedido para redefinir a senha da sua conta.</p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="display: inline-block; padding: 12px 20px; background: #167a68; color: #ffffff; text-decoration: none; border-radius: 7px; font-weight: 600;">
          Redefinir minha senha
        </a>
      </p>
      <p style="font-size: 13px; color: #5c6c65;">Este link expira em 30 minutos. Se você não solicitou essa alteração, basta ignorar este e-mail.</p>
    </div>
  `.trim()

  const text = `RK control — Redefinição de senha\n\nAcesse o link abaixo (válido por 30 minutos):\n${resetUrl}\n\nSe você não solicitou essa alteração, ignore este e-mail.`

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [to],
        subject: 'RK control — Redefinição de senha',
        html,
        text,
      }),
    })

    if (!response.ok) {
      logger.error({ status: response.status }, 'Resend retornou erro ao enviar e-mail de recuperação')
      return false
    }

    return true
  } catch (error) {
    logger.error({ err: error }, 'falha de rede ao enviar e-mail via Resend')
    return false
  }
}

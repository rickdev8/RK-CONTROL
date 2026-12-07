import { Router, type Request, type Response } from 'express'
import { authenticate, userId } from '../../middlewares/auth.js'
import { expensiveLimiter } from '../../middlewares/rate-limit.js'
import { body, validate } from '../../middlewares/validate.js'
import * as smartEntryService from './smart-entry.service.js'

async function interpretText(req: Request, res: Response) {
  const { text } = body(req, smartEntryService.interpretTextSchema)
  res.json({ data: await smartEntryService.interpretText(userId(req), text) })
}

async function interpretReceipt(req: Request, res: Response) {
  const { fileName } = body(req, smartEntryService.interpretReceiptSchema)
  // Ponto de extensão para OCR / Vision API; por enquanto usa o parser estruturado.
  const suggestion = await smartEntryService.interpretText(userId(req), 'Compra de 86,40 no mercado hoje no cartão')
  res.json({ data: { ...suggestion, imageName: fileName } })
}

export const smartEntryRouter = Router()
smartEntryRouter.use(authenticate, expensiveLimiter)
smartEntryRouter.post('/interpret-text', validate({ body: smartEntryService.interpretTextSchema }), interpretText)
smartEntryRouter.post('/interpret-receipt', validate({ body: smartEntryService.interpretReceiptSchema }), interpretReceipt)

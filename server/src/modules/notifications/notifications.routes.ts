import { Router, type Request, type Response } from 'express'
import { authenticate, userId } from '../../middlewares/auth.js'
import { params, query, validate } from '../../middlewares/validate.js'
import { prisma } from '../../config/prisma.js'
import { AppError } from '../../shared/errors.js'
import { pageArgs, pageMeta } from '../../shared/pagination.js'
import { idParamsSchema, paginationSchema } from '../../shared/schemas.js'

async function list(req: Request, res: Response) {
  const uid = userId(req)
  const { page, pageSize } = query(req, paginationSchema)

  const [total, unreadCount, items] = await Promise.all([
    prisma.notification.count({ where: { userId: uid } }),
    prisma.notification.count({ where: { userId: uid, readAt: null } }),
    prisma.notification.findMany({
      where: { userId: uid },
      orderBy: { createdAt: 'desc' },
      ...pageArgs(page, pageSize),
    }),
  ])

  res.json({ data: { items, unreadCount, meta: pageMeta(page, pageSize, total) } })
}

async function markRead(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  const updated = await prisma.notification.updateMany({
    where: { id, userId: userId(req), readAt: null },
    data: { readAt: new Date() },
  })
  if (updated.count === 0) {
    const exists = await prisma.notification.findFirst({ where: { id, userId: userId(req) }, select: { id: true } })
    if (!exists) throw AppError.notFound('Notificação')
  }
  res.status(204).send()
}

async function markAllRead(req: Request, res: Response) {
  await prisma.notification.updateMany({
    where: { userId: userId(req), readAt: null },
    data: { readAt: new Date() },
  })
  res.status(204).send()
}

export const notificationsRouter = Router()
notificationsRouter.use(authenticate)
notificationsRouter.get('/', validate({ query: paginationSchema }), list)
notificationsRouter.patch('/:id/read', validate({ params: idParamsSchema }), markRead)
notificationsRouter.post('/read-all', markAllRead)

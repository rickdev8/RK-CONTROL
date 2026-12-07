import { Router, type Request, type Response } from 'express'
import { authenticate, userId } from '../../middlewares/auth.js'
import { body, params, query, validate } from '../../middlewares/validate.js'
import { idParamsSchema } from '../../shared/schemas.js'
import { createAccountSchema, listAccountsQuerySchema, updateAccountSchema } from './accounts.schema.js'
import * as accountsService from './accounts.service.js'

async function list(req: Request, res: Response) {
  const { includeArchived } = query(req, listAccountsQuerySchema)
  res.json({ data: await accountsService.listAccounts(userId(req), includeArchived) })
}

async function create(req: Request, res: Response) {
  res.status(201).json({ data: await accountsService.createAccount(userId(req), body(req, createAccountSchema)) })
}

async function update(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  res.json({ data: await accountsService.updateAccount(userId(req), id, body(req, updateAccountSchema)) })
}

async function remove(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  const result = await accountsService.deleteAccount(userId(req), id)
  if (result.archived) {
    res.json({ data: { archived: true, message: 'Conta arquivada por possuir transações vinculadas.' } })
    return
  }
  res.status(204).send()
}

export const accountsRouter = Router()
accountsRouter.use(authenticate)
accountsRouter.get('/', validate({ query: listAccountsQuerySchema }), list)
accountsRouter.post('/', validate({ body: createAccountSchema }), create)
accountsRouter.patch('/:id', validate({ params: idParamsSchema, body: updateAccountSchema }), update)
accountsRouter.delete('/:id', validate({ params: idParamsSchema }), remove)

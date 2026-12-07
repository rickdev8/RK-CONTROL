import { Router, type Request, type Response } from 'express'
import { authenticate, userId } from '../../middlewares/auth.js'
import { body, params, query, validate } from '../../middlewares/validate.js'
import { idParamsSchema } from '../../shared/schemas.js'
import { createCategorySchema, listCategoriesQuerySchema, updateCategorySchema } from './categories.schema.js'
import * as categoriesService from './categories.service.js'

async function list(req: Request, res: Response) {
  const { kind, page, pageSize } = query(req, listCategoriesQuerySchema)
  if (page !== undefined || pageSize !== undefined) {
    res.json({
      data: await categoriesService.listCategoriesPaged(userId(req), {
        kind,
        page: page ?? 1,
        pageSize: pageSize ?? 10,
      }),
    })
    return
  }
  res.json({ data: await categoriesService.listCategories(userId(req), kind) })
}

async function create(req: Request, res: Response) {
  res.status(201).json({ data: await categoriesService.createCategory(userId(req), body(req, createCategorySchema)) })
}

async function update(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  res.json({ data: await categoriesService.updateCategory(userId(req), id, body(req, updateCategorySchema)) })
}

async function remove(req: Request, res: Response) {
  const { id } = params(req, idParamsSchema)
  const result = await categoriesService.deleteCategory(userId(req), id)
  if (result.archived) {
    res.json({ data: { archived: true, message: 'Categoria arquivada por possuir transações.' } })
    return
  }
  res.status(204).send()
}

export const categoriesRouter = Router()
categoriesRouter.use(authenticate)
categoriesRouter.get('/', validate({ query: listCategoriesQuerySchema }), list)
categoriesRouter.post('/', validate({ body: createCategorySchema }), create)
categoriesRouter.patch('/:id', validate({ params: idParamsSchema, body: updateCategorySchema }), update)
categoriesRouter.delete('/:id', validate({ params: idParamsSchema }), remove)

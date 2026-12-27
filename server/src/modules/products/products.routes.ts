import { Hono } from 'hono'
import { productInputSchema } from '../../../../shared/src/product.ts'
import type { Db } from '../../db/client.ts'
import { parseBody } from '../../lib/validation.ts'
import { createProduct, deleteProduct, getProduct, listProducts, updateProduct } from './products.service.ts'

export function productRoutes(db: Db) {
  return new Hono()
    .get('/', (c) => c.json(listProducts(db)))
    .get('/:id', (c) => c.json(getProduct(db, c.req.param('id'))))
    .post('/', async (c) => c.json(createProduct(db, await parseBody(c, productInputSchema)), 201))
    .put('/:id', async (c) => {
      const input = await parseBody(c, productInputSchema)
      return c.json(updateProduct(db, c.req.param('id'), input))
    })
    .delete('/:id', (c) => {
      deleteProduct(db, c.req.param('id'))
      return c.body(null, 204)
    })
}

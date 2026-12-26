import { Hono } from 'hono'
import { orderFilterSchema, orderInputSchema, orderUpdateSchema } from '../../../../shared/src/order.ts'
import type { Db } from '../../db/client.ts'
import { parseBody, parseQuery } from '../../lib/validation.ts'
import { createOrder, deleteOrder, getOrder, listOrders, updateOrder } from './orders.service.ts'

export function orderRoutes(db: Db) {
  return new Hono()
    .get('/', (c) => c.json(listOrders(db, parseQuery(c, orderFilterSchema))))
    .get('/:id', (c) => c.json(getOrder(db, c.req.param('id'))))
    .post('/', async (c) => c.json(createOrder(db, await parseBody(c, orderInputSchema)), 201))
    .put('/:id', async (c) => {
      const input = await parseBody(c, orderUpdateSchema)
      return c.json(updateOrder(db, c.req.param('id'), input))
    })
    .delete('/:id', (c) => {
      deleteOrder(db, c.req.param('id'))
      return c.body(null, 204)
    })
}

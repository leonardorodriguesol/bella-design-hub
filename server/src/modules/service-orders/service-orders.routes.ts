import { Hono } from 'hono'
import {
  serviceOrderFilterSchema,
  serviceOrderInputSchema,
  serviceOrderStatusInputSchema,
} from '../../../../shared/src/service-order.ts'
import type { Db } from '../../db/client.ts'
import { parseBody, parseQuery } from '../../lib/validation.ts'
import {
  createServiceOrder,
  deleteServiceOrder,
  getServiceOrder,
  listServiceOrders,
  updateServiceOrder,
  updateServiceOrderStatus,
} from './service-orders.service.ts'

export function serviceOrderRoutes(db: Db) {
  return new Hono()
    .get('/', (c) => c.json(listServiceOrders(db, parseQuery(c, serviceOrderFilterSchema))))
    .get('/:id', (c) => c.json(getServiceOrder(db, c.req.param('id'))))
    .post('/', async (c) => c.json(createServiceOrder(db, await parseBody(c, serviceOrderInputSchema)), 201))
    .put('/:id', async (c) => {
      const input = await parseBody(c, serviceOrderInputSchema)
      return c.json(updateServiceOrder(db, c.req.param('id'), input))
    })
    .patch('/:id/status', async (c) => {
      const { status } = await parseBody(c, serviceOrderStatusInputSchema)
      return c.json(updateServiceOrderStatus(db, c.req.param('id'), status))
    })
    .delete('/:id', (c) => {
      deleteServiceOrder(db, c.req.param('id'))
      return c.body(null, 204)
    })
}

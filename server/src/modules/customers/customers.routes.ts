import { Hono } from 'hono'
import { customerInputSchema } from '../../../../shared/src/customer.ts'
import type { Db } from '../../db/client.ts'
import { parseBody } from '../../lib/validation.ts'
import { createCustomer, deleteCustomer, getCustomer, listCustomers, updateCustomer } from './customers.service.ts'

export function customerRoutes(db: Db) {
  return new Hono()
    .get('/', (c) => c.json(listCustomers(db)))
    .get('/:id', (c) => c.json(getCustomer(db, c.req.param('id'))))
    .post('/', async (c) => c.json(createCustomer(db, await parseBody(c, customerInputSchema)), 201))
    .put('/:id', async (c) => {
      const input = await parseBody(c, customerInputSchema)
      return c.json(updateCustomer(db, c.req.param('id'), input))
    })
    .delete('/:id', (c) => {
      deleteCustomer(db, c.req.param('id'))
      return c.body(null, 204)
    })
}

import { Hono } from 'hono'
import { expenseFilterSchema, expenseInputSchema } from '../../../../shared/src/expense.ts'
import type { Db } from '../../db/client.ts'
import { parseBody, parseQuery } from '../../lib/validation.ts'
import { createExpense, deleteExpense, getExpense, listExpenses, updateExpense } from './expenses.service.ts'

export function expenseRoutes(db: Db) {
  return new Hono()
    .get('/', (c) => c.json(listExpenses(db, parseQuery(c, expenseFilterSchema))))
    .get('/:id', (c) => c.json(getExpense(db, c.req.param('id'))))
    .post('/', async (c) => c.json(createExpense(db, await parseBody(c, expenseInputSchema)), 201))
    .put('/:id', async (c) => {
      const input = await parseBody(c, expenseInputSchema)
      return c.json(updateExpense(db, c.req.param('id'), input))
    })
    .delete('/:id', (c) => {
      deleteExpense(db, c.req.param('id'))
      return c.body(null, 204)
    })
}

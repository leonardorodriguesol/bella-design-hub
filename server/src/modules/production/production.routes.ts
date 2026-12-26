import { Hono } from 'hono'
import {
  productionScheduleFilterSchema,
  productionScheduleInputSchema,
  productionStatusInputSchema,
} from '../../../../shared/src/production.ts'
import type { Db } from '../../db/client.ts'
import { parseBody, parseQuery } from '../../lib/validation.ts'
import {
  deleteSchedule,
  getSchedule,
  listSchedules,
  planProduction,
  updateScheduleStatus,
} from './production.service.ts'

export function productionRoutes(db: Db) {
  return new Hono()
    .get('/', (c) => c.json(listSchedules(db, parseQuery(c, productionScheduleFilterSchema))))
    .get('/:id', (c) => c.json(getSchedule(db, c.req.param('id'))))
    .post('/', async (c) => {
      const { created, schedule } = planProduction(db, await parseBody(c, productionScheduleInputSchema))
      return c.json(schedule, created ? 201 : 200)
    })
    .patch('/:id/status', async (c) => {
      const { status } = await parseBody(c, productionStatusInputSchema)
      return c.json(updateScheduleStatus(db, c.req.param('id'), status))
    })
    .delete('/:id', (c) => {
      deleteSchedule(db, c.req.param('id'))
      return c.body(null, 204)
    })
}

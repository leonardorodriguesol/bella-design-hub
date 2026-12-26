import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import type { Db } from './db/client.ts'
import { handleError } from './lib/errors.ts'
import { localOnly } from './lib/local-only.ts'
import { customerRoutes } from './modules/customers/customers.routes.ts'
import { expenseRoutes } from './modules/expenses/expenses.routes.ts'
import { orderRoutes } from './modules/orders/orders.routes.ts'
import { productionRoutes } from './modules/production/production.routes.ts'
import { productRoutes } from './modules/products/products.routes.ts'
import { serviceOrderRoutes } from './modules/service-orders/service-orders.routes.ts'

interface AppOptions {
  db: Db
  /** Origens aceitas além do próprio servidor. */
  allowedOrigins?: string[]
}

export function createApp({ db, allowedOrigins = [] }: AppOptions) {
  const app = new Hono()

  app.use(localOnly(allowedOrigins))
  app.onError(handleError)

  app.get('/health', (c) => {
    db.get(sql`select 1`)
    return c.text('Healthy')
  })

  app.route('/api/customers', customerRoutes(db))
  app.route('/api/expenses', expenseRoutes(db))
  app.route('/api/products', productRoutes(db))
  app.route('/api/productionSchedules', productionRoutes(db))
  app.route('/api/orders', orderRoutes(db))
  app.route('/api/serviceOrders', serviceOrderRoutes(db))

  return app
}

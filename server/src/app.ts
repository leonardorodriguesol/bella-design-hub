import { serveStatic } from '@hono/node-server/serve-static'
import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import type { Db } from './db/client.ts'
import { errorHandler } from './lib/errors.ts'
import { localOnly } from './lib/local-only.ts'
import type { Log } from './lib/log.ts'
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
  /** Pasta do build do React. Sem ela, só a API responde. */
  webDir?: string
  /** Recebe os erros inesperados, já sem dados de clientes. */
  log?: Log
}

const isApiPath = (path: string) => path === '/api' || path.startsWith('/api/')

export function createApp({ db, allowedOrigins = [], webDir, log = console.error }: AppOptions) {
  const app = new Hono()

  app.use(localOnly(allowedOrigins))
  app.onError(errorHandler(log))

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
  app.notFound((c) => c.json({ message: 'Rota não encontrada.' }, 404))

  if (webDir) {
    const file = serveStatic({ root: webDir })
    // o que não é arquivo é rota do React
    const index = serveStatic({ root: webDir, path: 'index.html' })
    // rota que não existe na API não vira a página
    app.get('*', (c, next) => (isApiPath(c.req.path) ? next() : file(c, next)))
    app.get('*', (c, next) => (isApiPath(c.req.path) ? next() : index(c, next)))
  }

  return app
}

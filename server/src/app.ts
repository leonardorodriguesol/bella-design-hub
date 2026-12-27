import { serveStatic } from '@hono/node-server/serve-static'
import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { secureHeaders } from 'hono/secure-headers'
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

/** 1 MB: sobra para qualquer cadastro. Sem limite, um envio gigante derruba o programa. */
const MAX_BODY_BYTES = 1024 * 1024

/** Só o próprio programa: nada de outros sites, nem a tela dentro da página de outro site. */
const CONTENT_SECURITY_POLICY = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'"],
  // a impressão da OS e do plano de produção usa estilos dentro da página
  styleSrc: ["'self'", "'unsafe-inline'"],
  // o Vite embute imagens pequenas como data:
  imgSrc: ["'self'", 'data:'],
  connectSrc: ["'self'"],
  objectSrc: ["'none'"],
  baseUri: ["'none'"],
  formAction: ["'self'"],
  frameAncestors: ["'none'"],
}

const isApiPath = (path: string) => path === '/api' || path.startsWith('/api/')

export function createApp({ db, allowedOrigins = [], webDir, log = console.error }: AppOptions) {
  const app = new Hono()

  // antes das recusas, para valer também nelas
  app.use(
    secureHeaders({
      contentSecurityPolicy: CONTENT_SECURITY_POLICY,
      xFrameOptions: 'DENY',
      // o programa usa HTTP dentro do próprio computador
      strictTransportSecurity: false,
    }),
  )
  app.use(async (c, next) => {
    await next()
    // dados de clientes não ficam no cache da janela
    if (isApiPath(c.req.path)) c.header('Cache-Control', 'no-store')
  })
  app.use(localOnly(allowedOrigins))
  app.use(
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => c.json({ message: 'Os dados enviados são grandes demais.' }, 413),
    }),
  )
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

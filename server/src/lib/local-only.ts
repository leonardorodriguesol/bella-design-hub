import { createMiddleware } from 'hono/factory'

const LOCAL_HOST = /^(127\.0\.0\.1|localhost)(:\d+)?$/i
const METHODS_WITH_BODY = ['POST', 'PUT', 'PATCH']

/**
 * Sem login, o servidor só atende o próprio computador: recusa outro Host (DNS rebinding)
 * e outra Origin, e exige JSON para que um site não envie formulário. Não envia CORS.
 */
export function localOnly(allowedOrigins: string[]) {
  return createMiddleware(async (c, next) => {
    const host = c.req.header('host') ?? ''
    const origin = c.req.header('origin')
    const originAllowed = origin === undefined || origin === `http://${host}` || allowedOrigins.includes(origin)

    if (!LOCAL_HOST.test(host) || !originAllowed) return c.json({ message: 'Acesso não permitido.' }, 403)

    const mediaType = c.req.header('content-type')?.split(';')[0].trim().toLowerCase()
    if (METHODS_WITH_BODY.includes(c.req.method) && mediaType !== 'application/json') {
      return c.json({ message: 'Envie os dados em JSON.' }, 415)
    }

    await next()
  })
}
